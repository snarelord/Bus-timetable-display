// Bus departure board case: XIAO ESP32C6 + 1.8" ST7735 module (landscape).
// Two builds (set `wiring`): "dupont" = jumpers on header pins, 36 mm deep;
// "soldered" = wires soldered straight to both boards, ~16 mm deep.
// The back cover is held by two M2 screws through the side walls into heat-set inserts in the
// cover, so nothing inside the body gets in the way of sliding the screen in from the back.
// The XIAO is attached to the cover: snapped into a cradle (dupont) or taped down (soldered).
//
// Parts (set `part`, or run ./build.sh to export them all to stl/):
//   body       main shell. Print face-down (front on the bed); no supports needed
//   back       back cover with the XIAO holder. Exported outside-face-down
//   stand      desk cradle; the case sits in it tilted back by `tilt` degrees
//   wall       wall bracket: screw it to the wall and drop the case in
//   fit_test   only the front bezel and screen posts: a quick print to check the screen fits
//   assembly   everything, for looking at (not for printing)
//   inside     body with the screen, and the cover with the XIAO pulled back from it
//   cutaway    closed case cut in half at the XIAO, everything in place
//
// Design coordinates, as if looking at the screen: x = left -> right, y = bottom -> top,
// z = depth from the front face backwards. Printable parts are mirrored on export so they
// come out the right way round.

$fn = 48;
part = "assembly"; // [assembly, inside, cutaway, body, back, stand, wall, fit_test]

/* [Screen module: measure with calipers, landscape, looking at the screen] */
pcb_w = 58.0;          // PCB width (long side)
pcb_h = 34.0;          // PCB height
pcb_t = 1.6;           // PCB thickness
hole_inset_x = 2.5;    // mounting hole centre -> nearest left/right PCB edge
hole_inset_y = 2.5;    // mounting hole centre -> nearest top/bottom PCB edge
display_t = 2.6;       // PCB front face -> glass front face
active_w = 35.0;       // lit area = the white border on the boot test screen
active_h = 28.0;
active_x = 9.5;        // PCB left edge -> left side of the lit area (measured: the first print at 11.5 needed shifting 2 mm left)
active_y = 3.0;        // PCB bottom edge -> bottom of the lit area
header_side = "right"; // which end the screen's 8 header pins are at: "left" or "right" (measured: right)
back_parts_t = 3.0;    // tallest part on the back of the screen PCB (SD card slot)

/* [XIAO ESP32C6] */
xiao_l = 21.0;
xiao_w = 17.8;
xiao_t = 1.2;          // PCB thickness
usb_w = 9.0;           // USB-C socket shell
usb_h = 3.3;
usb_len = 7.4;         // socket length along the board
usb_overhang = 1.0;    // how far the socket sticks out past the PCB edge

/* [Wiring] */
wiring = "dupont";     // "dupont" (jumpers on header pins) or "soldered" (wires soldered direct, slim)
dupont_room = 20.5;    // dupont: XIAO pins -> back of screen: 2.5 header + 14 Dupont housing + 4 wire bend
tape_t = 0.6;          // soldered: double-sided tape between the XIAO and the cover

/* [Case] */
wall = 2.0;
front_t = 1.6;         // bezel in front of the glass
back_t = 2.0;
corner_r = 3.0;
gap = 0.4;             // clearance around the screen PCB
fit = 0.15;            // clearance in the slots that grip the XIAO
win_margin = 0.5;      // window extends this far past the lit area
post_d = 5.0;          // screen posts; M2 self-tapping screws into 1.7 mm pilot holes
insert_d = 3.2;        // heat-set insert hole (use your inserts' recommended size)
insert_depth = 6.5;    // room for an M2x6 countersunk screw through the 2 mm side wall
lid_block = [8, 7];    // blocks on the cover that hold the inserts: x (into the case), y
plug_w = 13.0;         // oversize opening for the USB-C plug's moulding
plug_h = 7.5;

/* [Stand and wall bracket] */
tilt = 12;
cradle_l = 44;
cradle_t = 3;

// ---------------------------------------------------------------- derived

in_w = pcb_w + 2 * gap;
in_h = pcb_h + 2 * gap;
out_w = in_w + 2 * wall;
out_h = in_h + 2 * wall;

pcb_x0 = wall + gap;                     // screen PCB bottom-left corner
pcb_y0 = wall + gap;
pcb_front_z = front_t + display_t;
pcb_back_z = pcb_front_z + pcb_t;
screen_back_z = pcb_back_z + back_parts_t;

// The XIAO lies parallel to the back cover.
//   dupont:   pin side faces the screen (jumpers plug on there), USB-C side faces the cover
//   soldered: flat pin side is taped to the cover, USB-C side faces the screen
soldered = wiring == "soldered";
shell_z0 = soldered ? screen_back_z + 0.5 : screen_back_z + dupont_room + xiao_t;  // USB-C shell
shell_z1 = shell_z0 + usb_h;
xz0 = soldered ? shell_z1 : screen_back_z + dupont_room;  // XIAO board: face towards the screen
xz1 = xz0 + xiao_t;                                       // face towards the cover
seam_z = soldered ? xz1 + tape_t : shell_z1 + 0.2;        // body depth = inside face of the back cover
out_d = seam_z + back_t;
lid_block_d = soldered ? 5.2 : 7;        // shorter in the slim case, to stay clear of the screen

xiao_right = header_side == "left";      // XIAO goes at the end away from the screen header
usb_y = wall + 2.0 + xiao_w / 2;         // low in the case, leaving room for the cradle's corner hooks
usb_z = (shell_z0 + shell_z1) / 2;
x_wall_in = out_w - wall;                // (right-hand frame) inside face of the side wall
x_end = x_wall_in - 1.2;                 // USB end of the XIAO: room for the cradle's end stops
x_far = x_end - xiao_l;                  // far end of the XIAO

screen_holes = [for (hx = [hole_inset_x, pcb_w - hole_inset_x], hy = [hole_inset_y, pcb_h - hole_inset_y])
                [pcb_x0 + hx, pcb_y0 + hy]];
// Cover screws: one through each side wall, high up (clear of the XIAO) and near the back.
lid_y = out_h - wall - lid_block[1] / 2 - 0.6;
lid_z = seam_z - lid_block_d / 2;

echo(str("case outside (", wiring, "): ", out_w, " x ", out_h, " x ", out_d, " mm (w x h x d)"));

// ---------------------------------------------------------------- helpers

module rrect(w, h, r) { offset(r = r) offset(delta = -r) square([w, h]); }

// XIAO features are drawn for the right-hand end and mirrored when it belongs on the left.
module at_xiao_end() {
  if (xiao_right) children();
  else translate([out_w, 0, 0]) mirror([1, 0, 0]) children();
}

// ---------------------------------------------------------------- body

module window() {
  x0 = pcb_x0 + active_x - win_margin;
  y0 = pcb_y0 + active_y - win_margin;
  w = active_w + 2 * win_margin;
  h = active_h + 2 * win_margin;
  hull() {  // 45-degree chamfer, wider at the front, for viewing angle
    translate([x0, y0, front_t]) cube([w, h, 0.01]);
    translate([x0 - front_t, y0 - front_t, -0.01]) cube([w + 2 * front_t, h + 2 * front_t, 0.01]);
  }
  translate([x0, y0, front_t - 0.01]) cube([w, h, 1]);
}

// Countersunk M2 holes through the left and right walls for the cover screws.
module lid_screw_holes() {
  for (side = [0, 1]) translate([side == 0 ? -0.01 : out_w + 0.01, lid_y, lid_z]) rotate([0, side == 0 ? 90 : -90, 0]) {
    cylinder(d = 2.4, h = wall + 1);
    cylinder(d1 = 4.4, d2 = 2.4, h = 1.0);
  }
}

// Right-hand frame: rounded opening in the side wall for the USB-C plug and its moulding.
// It straddles the seam, so it is cut from both the body and the cover.
module usb_opening() {
  translate([x_wall_in - 0.5, usb_y, usb_z]) rotate([0, 90, 0])
    linear_extrude(wall + 1) offset(r = 1.5) offset(delta = -1.5) square([plug_h, plug_w], center = true);
}

module body() {
  difference() {
    union() {
      difference() {
        linear_extrude(seam_z) rrect(out_w, out_h, corner_r);
        translate([wall, wall, front_t]) linear_extrude(seam_z) rrect(in_w, in_h, corner_r - wall);
      }
      // The only things inside the body: the screen posts, right at the front.
      for (p = screen_holes) translate([p.x, p.y, front_t - 0.01]) cylinder(d = post_d, h = display_t + 0.01);
    }
    window();
    for (p = screen_holes) translate([p.x, p.y, 0.8]) cylinder(d = 1.7, h = out_d);
    lid_screw_holes();
    at_xiao_end() usb_opening();
  }
}

// ---------------------------------------------------------------- back cover

// Right-hand frame. The XIAO snaps into this cradle on the cover by itself: tilt it, slide the
// USB end under the two corner hooks, press the far end down until the hook clicks.
// Only the board's edge strips are touched (the header starts ~1.6 mm in from each end).
snap_arm = [0.8, 5];   // far-end hook arm: thickness (it flexes this way), width
snap_lip = 0.4;        // how far the far-end hook reaches over the board
snap_relief = 1.5;     // the arm is rooted this deep in a pocket in the cover, to make it springier
// Clearances and sizes below were loosened after the first print: 0.15 mm everywhere was too
// tight (the hooks' undersides sag when printed) and a 1.2 mm corner post snapped.
cradle_gap_z = 0.4;    // board's pin side -> underside of the corner hooks
cradle_gap_y = 0.3;    // beside the board's long edges
snap_gap_z = 0.25;     // board's pin side -> the far-end snap's catch
hook_side_t = 1.4;     // corner hook posts beside the board (the most that fits without changing the body)
hook_lip = [1.2, 1.5, 1.2];  // corner hook lip: along the board (stays before the first pin), across it, thickness

module xiao_cradle() {
  xiao_front_z = xz0;  // pin side
  xiao_back_z = xz1;   // component side
  // USB end: hooks over the pin side of both corners, with stops beside and beyond them.
  // Nothing touches the component side here, so the BOOT/RESET buttons by the socket stay clear.
  for (s = [-1, 1]) {
    edge = usb_y + s * xiao_w / 2;
    lip_z = xiao_front_z - cradle_gap_z - hook_lip[2];
    difference() {
      translate([x_end - hook_lip[0], s > 0 ? edge - hook_lip[1] : edge - cradle_gap_y - hook_side_t, lip_z])
        cube([x_wall_in - 0.25 - (x_end - hook_lip[0]), hook_lip[1] + cradle_gap_y + hook_side_t, seam_z - lip_z + 0.01]);
      translate([x_end - 5, usb_y - xiao_w / 2 - cradle_gap_y, xiao_front_z - cradle_gap_z])
        cube([5 + fit, xiao_w + 2 * cradle_gap_y, out_d]);
    }
  }
  // Far end: two pads under the board's edge strip...
  for (s = [-1, 1]) translate([x_far - 0.6, usb_y + s * 5.5 - 1.5, xiao_back_z + fit])
    cube([1.4, 3, seam_z - xiao_back_z - fit + 0.01]);
  // ...and between them the snap hook: flat catch on the cover side, ramp on the side the board comes from.
  xa = x_far - fit;
  zc = xiao_front_z - snap_gap_z;
  ramp = 1.0;
  translate([0, usb_y - snap_arm[1] / 2, 0]) {
    translate([xa - snap_arm[0], 0, zc - ramp]) cube([snap_arm[0], snap_arm[1], seam_z + snap_relief - (zc - ramp)]);
    hull() {
      translate([xa - 0.01, 0, zc - 0.01]) cube([snap_lip + 0.01, snap_arm[1], 0.01]);
      translate([xa - 0.01, 0, zc - ramp]) cube([0.01, snap_arm[1], ramp]);
    }
  }
}

// Pocket in the cover around the snap arm's root (leaves a 0.5 mm floor).
module xiao_snap_relief() {
  translate([x_far - fit - snap_arm[0] - 0.8, usb_y - snap_arm[1] / 2 - 0.6, seam_z - 0.01])
    cube([snap_arm[0] + 1.6, snap_arm[1] + 1.2, snap_relief + 0.01]);
}

// Right-hand frame, soldered build: the XIAO's flat pin side is taped to the cover. Four low
// L-shaped corner stops put the USB-C socket in line with the opening; they only reach 1.5 mm
// along each edge, clear of the first pads, so the wires can leave anywhere along the sides.
module xiao_tray() {
  h = tape_t + xiao_t / 2;
  t = 0.8;   // stop thickness: x_end leaves 1.2 mm to the wall
  for (ex = [x_far, x_end], ey = [usb_y - xiao_w / 2, usb_y + xiao_w / 2]) {
    dx = ex == x_end ? 1 : -1;
    dy = ey > usb_y ? 1 : -1;
    difference() {
      translate([min(ex - dx * 1.5, ex + dx * (fit + t)), min(ey - dy * 1.5, ey + dy * (fit + t)), seam_z - h])
        cube([1.5 + fit + t, 1.5 + fit + t, h + 0.01]);
      translate([x_far - fit, usb_y - xiao_w / 2 - fit, seam_z - h - 1]) cube([xiao_l + 2 * fit, xiao_w + 2 * fit, h + 2]);
    }
  }
}

// Blocks just inside the left and right walls, each with a sideways heat-set insert.
module lid_blocks() {
  for (side = [0, 1]) {
    x0 = side == 0 ? wall + 0.25 : out_w - wall - 0.25 - lid_block[0];
    difference() {
      translate([x0, lid_y - lid_block[1] / 2, seam_z - lid_block_d]) cube([lid_block[0], lid_block[1], lid_block_d + 0.01]);
      translate([side == 0 ? x0 - 0.01 : x0 + lid_block[0] + 0.01, lid_y, lid_z]) rotate([0, side == 0 ? 90 : -90, 0])
        cylinder(d = insert_d, h = insert_depth);
    }
  }
}

module back_cover() {
  lip_h = 1.5;
  lip_w = 1.2;
  lip_fit = 0.25;
  difference() {
    union() {
      difference() {
        translate([0, 0, seam_z]) linear_extrude(back_t) rrect(out_w, out_h, corner_r);
        if (!soldered) at_xiao_end() xiao_snap_relief();
      }
      difference() {  // locating lip just inside the walls
        translate([wall + lip_fit, wall + lip_fit, seam_z - lip_h]) linear_extrude(lip_h + 0.01) difference() {
          rrect(in_w - 2 * lip_fit, in_h - 2 * lip_fit, 0.75);
          offset(delta = -lip_w) rrect(in_w - 2 * lip_fit, in_h - 2 * lip_fit, 0.75);
        }
        at_xiao_end() translate([x_wall_in - lip_w - 1, usb_y - xiao_w / 2 - 2.0, 0]) cube([lip_w + 2, xiao_w + 4.0, out_d]);
      }
      // Everything that reaches inside the body is trimmed to the inside shape (rounded corners
      // included) with the same 0.25 mm clearance as the lip, so nothing can rub on the walls.
      intersection() {
        union() {
          at_xiao_end() if (soldered) xiao_tray(); else xiao_cradle();
          lid_blocks();
        }
        translate([wall + lip_fit, wall + lip_fit, 0]) linear_extrude(out_d + 1) rrect(in_w - 2 * lip_fit, in_h - 2 * lip_fit, 0.75);
      }
    }
    at_xiao_end() usb_opening();
  }
}

// ---------------------------------------------------------------- stand and wall bracket

// Cradle coordinates: x along the case width, y = front -> back, z = up. The case's bottom end
// sits in a slot tilted back by t degrees (0 for the wall bracket).
module cradle(t, wall_mount = false) {
  s = out_d + 0.6;
  lip = 3;  // just enough to stop it sliding; keeps the bottom of the screen visible
  y_back = cradle_t + s * cos(t);
  back_h = wall_mount ? 40 : 22;
  base_d = wall_mount ? y_back + cradle_t : y_back + cradle_t + 12;
  difference() {
    hull() {
      cube([cradle_l, base_d, cradle_t]);
      cube([cradle_l, cradle_t, cradle_t + s * sin(t) + lip]);
      translate([0, y_back, 0]) rotate([-t, 0, 0]) cube([cradle_l, cradle_t, back_h]);
    }
    translate([-1, y_back, cradle_t]) rotate([-t, 0, 0]) translate([0, -s, 0]) cube([cradle_l + 2, s, 100]);
    if (wall_mount)  // countersunk on the case side, hidden behind the case
      for (dx = [-11, 11]) translate([cradle_l / 2 + dx, y_back - 0.01, cradle_t + 22]) rotate([-90, 0, 0]) {
        cylinder(d = 4.2, h = cradle_t + 1);
        cylinder(d1 = 8.6, d2 = 4.2, h = 2.2);
      }
  }
}

// ---------------------------------------------------------------- ghost parts for the assembly view

// Screen header: 8 pins at one end, in the order printed on most of these modules.
screen_pins = ["LED", "SCK", "SDA", "A0", "RESET", "CS", "GND", "VCC"];
// Which XIAO pin each screen pin goes to, as [row, position from the far end] (see the wiring table).
xiao_pin_for = [[0, 6], [1, 1], [1, 3], [0, 4], [0, 5], [0, 3], [1, 5], [1, 4]];
wire_colours = ["#e8e8e8", "#f0c419", "#3b7dd8", "#2fa84f", "#8e44ad", "#e67e22", "#222222", "#d62f2f"];
header_x = header_side == "left" ? pcb_x0 + 2.5 : pcb_x0 + pcb_w - 2.5;

function screen_pin_pos(i) = [header_x, pcb_y0 + pcb_h / 2 - 8.89 + i * 2.54];
function xiao_pin_pos(rp) = let (p = [x_far + 2.9 + rp[1] * 2.54, usb_y + (rp[0] == 0 ? -1 : 1) * (xiao_w / 2 - 1.3)])
  xiao_right ? p : [out_w - p.x, p.y];

module screen_pcb() translate([pcb_x0, pcb_y0, pcb_front_z]) cube([pcb_w, pcb_h, pcb_t]);
module screen_glass() translate([pcb_x0 + active_x - 3, pcb_y0 + 0.5, front_t]) cube([active_w + 8, pcb_h - 1, display_t]);
module screen_lit() translate([pcb_x0 + active_x, pcb_y0 + active_y, front_t - 0.05]) cube([active_w, active_h, 0.1]);

module xiao_pcb() at_xiao_end() translate([x_far, usb_y - xiao_w / 2, xz0]) cube([xiao_l, xiao_w, xiao_t]);
module xiao_usb() at_xiao_end() translate([x_end + usb_overhang - usb_len, usb_y - usb_w / 2, shell_z0]) cube([usb_len, usb_w, usb_h]);

// Dupont: header pins with housings on both boards. Soldered: just the solder joints.
module screen_connectors() for (i = [0 : 7]) let (sp = screen_pin_pos(i))
  if (soldered) translate([sp.x, sp.y, pcb_back_z]) cylinder(d = 1.8, h = 1.0);
  else translate([sp.x - 1.27, sp.y - 1.27, pcb_back_z]) cube([2.54, 2.54, 16.5]);
module xiao_connectors() for (i = [0 : 7]) let (xp = xiao_pin_pos(xiao_pin_for[i]))
  if (soldered) translate([xp.x, xp.y, xz0 - 1.0]) cylinder(d = 1.6, h = 1.0);
  else translate([xp.x - 1.27, xp.y - 1.27, xz0 - 16.5]) cube([2.54, 2.54, 16.5]);
module connectors() { screen_connectors(); xiao_connectors(); }

// One wire from screen pin i to its XIAO pin, as a smooth-ish chain of segments.
module wire(i) {
  sp = screen_pin_pos(i);
  xp = xiao_pin_pos(xiao_pin_for[i]);
  a = soldered ? [sp.x, sp.y, pcb_back_z + 1.0] : [sp.x, sp.y, pcb_back_z + 16.5];
  b = soldered ? [xp.x, xp.y, xz0 - 1.0] : [xp.x, xp.y, xz0 - 16.5];
  lane = soldered ? screen_back_z - 1.6 + (i % 4) * 0.4 : (a.z + b.z) / 2 + 2 + (i % 4) * 1.2;  // spread them out
  pts = [a, [a.x - (a.x - b.x) * 0.1, a.y, lane], [(a.x + b.x) / 2, (a.y + b.y) / 2 + (i - 3.5) * 0.6, lane],
         [b.x + (a.x - b.x) * 0.1, b.y, lane], b];
  for (k = [0 : len(pts) - 2]) hull() {
    translate(pts[k]) sphere(d = soldered ? 0.9 : 1.4, $fn = 10);
    translate(pts[k + 1]) sphere(d = soldered ? 0.9 : 1.4, $fn = 10);
  }
}
module wires() for (i = [0 : 7]) color(wire_colours[i]) wire(i);

module screen_module() {
  color("#1f6f3f") screen_pcb();
  color("#111111") screen_glass();
  color("#ffb000") screen_lit();
}
module xiao_board() {
  color("#2050a0") xiao_pcb();
  color("silver") xiao_usb();
}

// Design coordinates -> upright world (front facing -y, up = +z). This is a reflection, which
// is why printable parts are mirrored on export.
module upright() multmatrix([[1, 0, 0, 0], [0, 0, 1, 0], [0, 1, 0, 0], [0, 0, 0, 1]]) children();

module assembly() {
  s = out_d + 0.6;
  y_back = cradle_t + s * cos(tilt);
  // case standing in the desk stand
  translate([-(out_w - cradle_l) / 2, y_back, cradle_t]) rotate([-tilt, 0, 0]) translate([0, -out_d - 0.3, 0]) upright() {
    color("#3b3b3b") body();
    color("#4a4a4a") back_cover();
    screen_module();
  }
  color("#8a8a8a") cradle(tilt);
  // opened up beside it
  translate([out_w + 25, 0, 0]) inside();
}

// Open body with the screen fitted, and beside it the cover turned round so its inside (with
// the XIAO on it) faces the same way.
module inside() {
  upright() {
    color("#ececec") body();
    screen_module();
    color("#333333") screen_connectors();
  }
  translate([2 * out_w + 15, out_d, 0]) rotate([0, 0, 180]) upright() {
    color("#cfcfcf") back_cover();
    xiao_board();
    color("#333333") xiao_connectors();
  }
}

// Closed case cut in half at the XIAO, seen from above: shows the whole stack front to back.
module cut() intersection() {
  children();
  translate([-1, -1, -1]) cube([out_w + 2, usb_y + 1, out_d + 2]);
}
module cutaway() upright() {
  color("#ececec") cut() body();
  color("#cfcfcf") cut() back_cover();
  color("#1f6f3f") cut() screen_pcb();
  color("#111111") cut() screen_glass();
  color("#2050a0") cut() xiao_pcb();
  color("silver") cut() xiao_usb();
  color("#333333") connectors();
  wires();
}

// ---------------------------------------------------------------- output

if (part == "assembly") assembly();
if (part == "inside") inside();
if (part == "cutaway") cutaway();
// Single pieces of the cutaway, upright, for composing comparison images.
if (part == "cut_shell") upright() cut() { body(); back_cover(); }
if (part == "cut_screen_pcb") upright() cut() screen_pcb();
if (part == "cut_screen_glass") upright() cut() screen_glass();
if (part == "cut_xiao_pcb") upright() cut() xiao_pcb();
if (part == "cut_xiao_usb") upright() cut() xiao_usb();
if (part == "cut_connectors") upright() connectors();
for (i = [0 : 7]) if (part == str("cut_wire", i)) upright() wire(i);
if (part == "body") translate([out_w, 0, 0]) mirror([1, 0, 0]) body();
if (part == "back") translate([0, 0, out_d]) mirror([0, 0, 1]) back_cover();
if (part == "stand") cradle(tilt);
if (part == "wall") cradle(0, true);
if (part == "fit_test") translate([out_w, 0, 0]) mirror([1, 0, 0]) intersection() {
  body();
  translate([-1, -1, -1]) cube([out_w + 2, out_h + 2, pcb_back_z + 2]);
}
