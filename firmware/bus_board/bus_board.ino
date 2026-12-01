// Bus departure board: XIAO ESP32C6 + 1.8" ST7735 TFT (160x128 landscape)
// Fetches GET /departures from the proxy every 30 s and draws an amber-on-black board
//
// Board:      XIAO_ESP32C6 (esp32 core 3.x)
// Libraries:  Adafruit ST7735 and ST7789, Adafruit GFX, ArduinoJson (v7)
// Setup:      copy secrets.example.h to secrets.h and fill it in

#include <Adafruit_GFX.h>
#include <Adafruit_ST7735.h>
#include <ArduinoJson.h>
#include <HTTPClient.h>
#include <SPI.h>
#include <WiFi.h>
#include <time.h>

#include "secrets.h"

// ---------------------------------------------------------------- settings

// Screen type. The boot test screen shows whether this is right:
//   colour bars labelled wrong (red shows blue) -> try INITR_GREENTAB or INITR_REDTAB

#define TFT_TAB INITR_BLACKTAB
#define TFT_INVERT false
#define TFT_ROTATION 1  // 1 = landscape; 3 = landscape upside down

#define BOARD_TITLE "Bedminster Parade"
#define BACKLIGHT 200          // 0-255 (needs BL wired to D0; ignored if BL is on 3V3)
#define USE_EXTERNAL_ANTENNA 0 // 1 = U.FL connector, 0 = built-in ceramic antenna

const uint32_t FETCH_EVERY_MS = 30000;
const uint32_t STALE_AFTER_MS = 5 * 60000;  // clear the board if the proxy is silent this long
const char *TZ_LONDON = "GMT0BST,M3.5.0/1,M10.5.0";

// ---------------------------------------------------------------- wiring (see project notes)

#define TFT_CS D3   // GPIO21
#define TFT_DC D2   // GPIO2 (A0 on the screen)
#define TFT_RST D1  // GPIO1
#define TFT_BL D0   // GPIO0, PWM backlight
// SCK = D8 (GPIO19), MOSI = D10 (GPIO18): the hardware SPI defaults.

Adafruit_ST7735 tft(TFT_CS, TFT_DC, TFT_RST);

// ---------------------------------------------------------------- layout (160 x 128)

const int W = 160;
const int ROWS = 5;
const int ROW_TOP = 15;
const int ROW_H = 23;     // 16 px of text + gap
const int DEST_X = 42;    // after a 3-character line number at size 2
const int DEST_CHARS = 9; // two lines of 9 characters at size 1

uint16_t AMBER, DIM, RED_ERR, BLACK_BG;

struct Departure {
  char line[5];
  char dest[32];
  char when[6];  // "19:54", "Due" or minutes for live buses
  char day[4];   // "Wed" when the departure isn't today, else empty
  bool live;
};

Departure shown[ROWS];  // what is on screen now, to redraw only rows that change
Departure incoming[ROWS];
int shownCount = -1;
uint32_t lastOkMs = 0;
bool everOk = false;
bool errorShown = false;
int clockMinute = -1;

// ---------------------------------------------------------------- drawing helpers

int textWidth(const char *s, int size) { return strlen(s) ? strlen(s) * 6 * size - size : 0; }

void drawText(int x, int y, const char *s, int size, uint16_t color) {
  tft.setTextSize(size);
  tft.setTextColor(color, BLACK_BG);
  tft.setCursor(x, y);
  tft.print(s);
}

// Copy printable ASCII only: the built-in font has no accented characters.
void copyAscii(char *dst, const char *src, size_t size) {
  size_t n = 0;
  for (; src && *src && n + 1 < size; src++) {
    if (*src >= 0x20 && *src < 0x7f) dst[n++] = *src;
  }
  dst[n] = '\0';
}

// Split a destination over two lines of `width` characters, breaking at a space if possible.
void wrapTwoLines(const char *s, char *l1, char *l2, int width) {
  int len = strlen(s);
  if (len <= width) {
    strcpy(l1, s);
    l2[0] = '\0';
    return;
  }
  int cut = width;
  while (cut > 0 && s[cut] != ' ') cut--;
  if (cut == 0) cut = width;  // one long word: hard break
  memcpy(l1, s, cut);
  l1[cut] = '\0';
  const char *rest = s + cut;
  while (*rest == ' ') rest++;
  strncpy(l2, rest, width);
  l2[width] = '\0';
  if ((int)strlen(rest) > width) {  // cut short: end with "." after the last letter, not after ", "
    int end = width - 1;
    while (end > 0 && (l2[end - 1] == ' ' || l2[end - 1] == ',')) end--;
    l2[end] = '.';
    l2[end + 1] = '\0';
  }
}

void drawHeader(const char *title, uint16_t color) {
  tft.fillRect(0, 0, 126, 10, BLACK_BG);
  drawText(2, 1, title, 1, color);
  tft.drawFastHLine(0, 11, W, DIM);
}

void drawClock() {
  struct tm now;
  if (!getLocalTime(&now, 0)) return;  // not synced yet
  if (now.tm_min == clockMinute) return;
  clockMinute = now.tm_min;
  char hhmm[6];
  strftime(hhmm, sizeof hhmm, "%H:%M", &now);
  drawText(W - 2 - textWidth(hhmm, 1), 1, hhmm, 1, AMBER);
}

void clearRows() { tft.fillRect(0, ROW_TOP, W, tft.height() - ROW_TOP, BLACK_BG); }

void drawMessage(const char *line1, const char *line2) {
  clearRows();
  drawText(2, ROW_TOP + 30, line1, 1, AMBER);
  drawText(2, ROW_TOP + 44, line2, 1, DIM);
  shownCount = -1;  // force a full redraw when data returns
}

void drawRow(int i, const Departure &d) {
  int y = ROW_TOP + i * ROW_H;
  tft.fillRect(0, y, W, 16, BLACK_BG);

  drawText(2, y, d.line, strlen(d.line) <= 3 ? 2 : 1, AMBER);

  char l1[DEST_CHARS + 1], l2[DEST_CHARS + 1];
  wrapTwoLines(d.dest, l1, l2, DEST_CHARS);
  drawText(DEST_X, y, l1, 1, AMBER);
  drawText(DEST_X, y + 8, l2, 1, AMBER);

  if (d.live && strcmp(d.when, "Due") != 0) {
    // "12" large with a small "min", right-aligned
    int numW = strlen(d.when) * 12;
    int x = W - 2 - (numW + textWidth("min", 1));
    drawText(x, y, d.when, 2, AMBER);
    drawText(x + numW, y + 8, "min", 1, AMBER);
  } else if (d.day[0]) {
    // Not today (late at night, or no buses scheduled today): small and dimmed, day above time,
    // so it can't be mistaken for a bus that's due soon.
    drawText(W - 2 - textWidth(d.day, 1), y, d.day, 1, DIM);
    drawText(W - 2 - textWidth(d.when, 1), y + 8, d.when, 1, DIM);
  } else {
    drawText(W - 2 - textWidth(d.when, 2), y, d.when, 2, AMBER);
  }
}

bool sameDeparture(const Departure &a, const Departure &b) {
  return a.live == b.live && !strcmp(a.line, b.line) && !strcmp(a.dest, b.dest) && !strcmp(a.when, b.when) &&
         !strcmp(a.day, b.day);
}

void showDepartures(int count) {
  if (count == 0) {
    if (shownCount != 0) {
      drawMessage("No more departures", "until the morning");
      shownCount = 0;
    }
    return;
  }
  if (shownCount <= 0) clearRows();
  for (int i = 0; i < ROWS; i++) {
    bool had = i < shownCount, has = i < count;
    if (has && (!had || !sameDeparture(incoming[i], shown[i]))) drawRow(i, incoming[i]);
    if (!has && had) tft.fillRect(0, ROW_TOP + i * ROW_H, W, 16, BLACK_BG);
    if (has) shown[i] = incoming[i];
  }
  shownCount = count;
}

// ---------------------------------------------------------------- data

// Returns the number of departures parsed, or -1 on any failure.
int fetchDepartures() {
  HTTPClient http;
  http.setConnectTimeout(4000);
  http.setTimeout(5000);
  if (!http.begin(PROXY_URL)) return -1;
  int status = http.GET();
  if (status != HTTP_CODE_OK) {
    Serial.printf("GET %s -> %d\n", PROXY_URL, status);
    http.end();
    return -1;
  }
  String body = http.getString();
  http.end();

  JsonDocument doc;
  DeserializationError err = deserializeJson(doc, body);
  if (err || !doc.is<JsonArray>()) {
    Serial.printf("bad JSON: %s\n", err.c_str());
    return -1;
  }
  int count = 0;
  for (JsonObject item : doc.as<JsonArray>()) {
    if (count == ROWS) break;
    Departure &d = incoming[count++];
    copyAscii(d.line, item["line"] | "?", sizeof d.line);
    copyAscii(d.dest, item["dest"] | "", sizeof d.dest);
    d.live = item["live"] | false;
    copyAscii(d.day, item["day"] | "", sizeof d.day);
    if (d.live) {
      int mins = item["mins"] | 0;
      if (mins <= 0) strcpy(d.when, "Due");
      else snprintf(d.when, sizeof d.when, "%d", mins > 99 ? 99 : mins);
    } else {
      copyAscii(d.when, item["time"] | "--:--", sizeof d.when);
    }
  }
  return count;
}

void refresh() {
  int count = -1;
  if (WiFi.status() == WL_CONNECTED) count = fetchDepartures();

  if (count >= 0) {
    lastOkMs = millis();
    everOk = true;
    if (errorShown) {
      drawHeader(BOARD_TITLE, AMBER);
      errorShown = false;
    }
    showDepartures(count);
    return;
  }

  drawHeader(WiFi.status() == WL_CONNECTED ? "Proxy offline" : "Wi-Fi lost", RED_ERR);
  errorShown = true;
  if (!everOk || millis() - lastOkMs > STALE_AFTER_MS) drawMessage("Waiting for the proxy:", PROXY_URL + 7);  // skip "http://"
}

// ---------------------------------------------------------------- boot

// Check the screen type: each bar should match its label, and the white border should be
// complete on all four sides with no noise outside it.
void testScreen() {
  tft.fillScreen(BLACK_BG);
  tft.drawRect(0, 0, tft.width(), tft.height(), ST77XX_WHITE);
  const struct { const char *label; uint16_t color; } bars[] = {
      {"RED", ST77XX_RED}, {"GREEN", ST77XX_GREEN}, {"BLUE", ST77XX_BLUE}};
  for (int i = 0; i < 3; i++) {
    int y = 8 + i * 28;
    tft.fillRect(8, y, tft.width() - 16, 22, bars[i].color);
    tft.setTextColor(ST77XX_WHITE);
    tft.setTextSize(2);
    tft.setCursor(14, y + 4);
    tft.print(bars[i].label);
  }
  tft.setTextSize(1);
  tft.setCursor(8, 100);
  tft.print("Bars match labels?");
  tft.setCursor(8, 112);
  tft.print("Border on all 4 sides?");
  delay(3000);
}

void connectWifi() {
  tft.fillScreen(BLACK_BG);
  drawHeader(BOARD_TITLE, AMBER);
  drawText(2, ROW_TOP + 30, "Connecting to Wi-Fi", 1, AMBER);
  drawText(2, ROW_TOP + 44, WIFI_SSID, 1, DIM);

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  for (int i = 0; i < 40 && WiFi.status() != WL_CONNECTED; i++) {
    delay(500);
    drawText(2 + (i % 26) * 6, ROW_TOP + 58, ".", 1, DIM);
  }
  Serial.printf("Wi-Fi %s, IP %s\n", WiFi.status() == WL_CONNECTED ? "connected" : "NOT connected",
                WiFi.localIP().toString().c_str());
}

void setup() {
  Serial.begin(115200);

#if USE_EXTERNAL_ANTENNA
  pinMode(3, OUTPUT);  // GPIO3 LOW enables the RF switch
  digitalWrite(3, LOW);
  pinMode(14, OUTPUT);  // GPIO14 HIGH selects the U.FL antenna
  digitalWrite(14, HIGH);
#endif

  pinMode(TFT_BL, OUTPUT);
  analogWrite(TFT_BL, BACKLIGHT);

  tft.initR(TFT_TAB);
  tft.setRotation(TFT_ROTATION);
  tft.invertDisplay(TFT_INVERT);
  AMBER = tft.color565(255, 176, 0);
  DIM = tft.color565(130, 85, 0);
  RED_ERR = tft.color565(255, 70, 40);
  BLACK_BG = ST77XX_BLACK;

  testScreen();
  connectWifi();
  configTzTime(TZ_LONDON, "pool.ntp.org", "time.google.com");

  tft.fillScreen(BLACK_BG);
  drawHeader(BOARD_TITLE, AMBER);
  refresh();
}

void loop() {
  static uint32_t lastFetchMs = millis();
  if (millis() - lastFetchMs >= FETCH_EVERY_MS) {
    lastFetchMs = millis();
    refresh();
  }
  drawClock();
  delay(200);
}
