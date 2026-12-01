# Putting the bus board together

There are two builds from the same model (`wiring` in [bus_board_case.scad](bus_board_case.scad)):

| | **Now (Dupont)** | **Slim (soldered)** |
|---|---|---|
| Depth | 36 mm | 16.4 mm |
| Wires | female–female Dupont jumpers on header pins | silicone wire soldered straight to both boards |
| XIAO held by | snap-in cradle on the cover | thin double-sided tape on the cover, between four corner stops |
| Soldering | none (apart from pressing in heat-set inserts) | 16 joints, plus removing header pins |
| Undo it later | unplug | desolder |
| Print files | `stl/` | `stl/slim/` |

![Both cases cut in half at the XIAO, same scale](preview/cutaway_comparison.png)

| Now: cover off | Slim: cover off |
|---|---|
| ![Now, opened](preview/inside.png) | ![Slim, opened](preview/inside_slim.png) |

In both, looking at the screen: the screen's header is at the **right**, the XIAO and its USB-C opening are at the **left**, low down, and the two cover screws go through the left and right walls near the back.

## Parts and tools

Both builds:
- XIAO ESP32C6 and the 1.8" ST7735 screen
- Printed body, back cover, and the desk stand or wall bracket
- 4 × M2×5 pan-head screws (self-tapping ideal) for the screen
- 2 × M2 heat-set inserts, up to 5 mm long, for a 3.2 mm hole
- 2 × M2×6 countersunk screws for the cover
- Soldering iron (also used to press in the inserts), small Phillips driver
- Wall bracket only: 2 small countersunk wood screws and wall plugs

Now (Dupont) also: 8 × female–female Dupont jumpers, 10 cm, ideally in the colours below.

Slim (soldered) also: 26–28 AWG silicone wire (up to 8 colours), solder and flux, desoldering wick or pump (or flush cutters), thin double-sided tape about 0.5–0.6 mm thick.

## Wiring (same for both)

| Screen pin (may also be labelled) | XIAO pin | Suggested colour |
|---|---|---|
| VCC | 3V3 | red |
| GND | GND | black |
| SCK / SCL / CLK | D8 | yellow |
| SDA / MOSI / DIN | D10 | blue |
| CS | D3 | orange |
| A0 / DC / RS | D2 | green |
| RESET / RST / RES | D1 | purple |
| LED / BL / BLK | D0 | white |

The screen's "SDA/SCL" are SPI, not I2C: don't use the XIAO's D4/D5.

**Test on the bench before closing anything up.** Flash [the firmware](../firmware/bus_board/bus_board.ino), power it over USB, and check the boot test screen (colour bars match their labels, white border on all four sides) and then the departures.

## Printing

PLA or PETG, 0.2 mm layers, 3 walls, 15–20% infill, no supports.
- **body**: as exported, face down. Keep the first layer clean: it's the front of the bezel.
- **back**: as exported, outside face down. The XIAO cradle and screw blocks point up.
- **stand / wall**: as exported. Print the one from the same folder as the case, because the slot matches the case's depth.

## Build: Now (Dupont)

1. **Inserts.** Press the 2 heat-set inserts sideways into the blocks at each end of the cover: iron about 220 °C for PLA (245 °C for PETG), insert on the tip, push straight in until flush, then hold something flat on it for a few seconds while it sets.
2. **Screen.** Slide it into the body from the open back, glass first, header pins at the right as you look at the front. Check the lit area sits evenly in the window, then fit the 4 M2×5 screws through its corner holes into the posts. Snug only: the posts are plastic.
3. **Jumpers on the screen.** Push one jumper onto each of the 8 header pins.
4. **XIAO into the cradle.** Header pins pointing up, away from the cover, USB-C socket towards the end of the cover with the opening. Tilt it, slide the USB-C end under the two corner hooks, then press the far end down until the hook clicks over it. (To remove it: push that hook back with a fingernail and lift.)
5. **Jumpers on the XIAO**, following the table. Check every one against the table now; it's fiddly to fix later.
6. **Close up.** Tuck the jumpers in, then bring the cover onto the body like closing a book: the lip goes inside the walls and the USB-C socket lines up with the side opening.
7. **Screws.** One M2×6 countersunk screw through each side wall into the inserts.
8. **Power.** Plug USB-C into the side opening. Then into the stand, or onto the wall bracket.

## Build: Slim (soldered)

1. **Remove the header pins.** On the screen: desolder them with wick or a pump, or clip them with flush cutters leaving about 1 mm to solder to. On the XIAO: desolder its headers if it has them.
2. **Cut 8 wires**, about 70 mm each (the boards end up about 45 mm apart), strip 2 mm, and tin the ends.
3. **Solder to the screen**: one wire per header pad, colours as in the table, wires leaving towards the left.
4. **Solder to the XIAO**: on the **USB-C side** of the board, because its flat back gets taped to the cover. Keep the joints low (about 1 mm) and let the wires leave sideways along the board's edges. Mind the BOOT and RESET buttons beside the socket.
5. **Bench test** (see above). Re-flowing a joint is easy now and awkward later.
6. **Inserts** into the cover blocks, as in the Dupont build.
7. **Screen into the body** from the back with the wires attached and the XIAO hanging free; 4 × M2×5 screws into the posts.
8. **XIAO onto the cover.** Put tape on its flat back, then press it down between the four low corner stops: USB-C socket at the end with the opening, socket side facing up (towards the screen).
9. **Close up.** Lay the wires flat across the back of the screen. They sit in the ~3 mm beside its components. Fold the cover over like a book, socket to the side opening.
10. **Screws, power, stand or bracket** as in the Dupont build.

The slim depth assumes nothing on the back of the screen is taller than 3 mm (`back_parts_t`, usually the SD card slot), with the XIAO's socket 0.5 mm above that. Measure the tallest part with calipers before printing; if it's taller, change `back_parts_t` and run `./build.sh`.

## If something's wrong

| Symptom | Likely cause |
|---|---|
| Backlight on, screen white or blank | CS, A0/DC or RESET on the wrong pin, or a loose jumper |
| Colours wrong (red shows blue) | Change `TFT_TAB` in the firmware to `INITR_GREENTAB` |
| "Wi-Fi lost" | 2.4 GHz network details in `secrets.h` |
| "Proxy offline" | The proxy service on the server; check `http://192.168.0.31:3000/health` |
| Worked on the bench, not after closing | A pinched wire or jumper pulled off; USB-C plug not fully in |
| USB-C plug won't seat | Plug moulding wider than 13 × 7.5 mm: try a slimmer cable, or raise `plug_w` / `plug_h` |

## Changing the design

All the dimensions are named settings at the top of [bus_board_case.scad](bus_board_case.scad). Change them, then run `./build.sh` to re-export every STL and preview.
