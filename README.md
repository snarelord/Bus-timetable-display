# Bus-timetable-display

## Proxy (Node 22+)

```sh
npm install
cp .env.example .env     # add your BODS_API_KEY (free, data.bus-data.dft.gov.uk)
npm run gtfs             # download the timetable (~450 MB, at most daily) and build the stop index
npm start                # GET /departures, GET /health
npm test
npm run dump             # snapshot buses in the box: LineRef ↔ PublishedLineName ↔ GTFS route_id/trip_id
npm run dump -- --from data/dumps/<time>   # re-print a saved snapshot offline
```

Everything downloaded lives in `data/` (gitignored): the GTFS zip and index in `data/gtfs/`, live snapshots in `data/dumps/`.
The server builds the index on first start if it's missing and rebuilds it once it's a day old.

## Server (systemd)

Runs on the home server as the `bus-proxy` service; see [deploy/bus-proxy.service](deploy/bus-proxy.service).

```sh
cd ~/bus-timetable-display && git pull && npm ci --omit=dev && sudo systemctl restart bus-proxy   # update
journalctl -u bus-proxy -f                                                                       # logs
```

## Firmware (XIAO ESP32C6 + 1.8" ST7735)

[firmware/bus_board/bus_board.ino](firmware/bus_board/bus_board.ino): Arduino IDE, board **XIAO_ESP32C6** (esp32 core 3.x),
libraries **Adafruit ST7735 and ST7789** and **ArduinoJson** (v7). Copy `secrets.example.h` to `secrets.h` (gitignored)
and set your 2.4 GHz Wi-Fi and the proxy URL. On boot it shows a colour/border test screen; if that looks wrong,
change `TFT_TAB` / `TFT_INVERT` at the top of the sketch.

## Case

3D-printed case in [case/](case/): two builds (Dupont jumpers, 36 mm deep; or soldered, 16.4 mm). See [case/ASSEMBLY.md](case/ASSEMBLY.md) for parts, wiring and assembly; `case/build.sh` exports the STLs.
