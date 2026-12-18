// RackForge 0.2.1 • assembly visualization
// Mating interface: RF-DT1 • units: mm
// Plastic fit proof. Keep equipment independently supported during fit checks.
// Left: synthetic-197-42-152 revision 1 | right: synthetic-204-43-169 revision 1
// Print: PETG, 0.4 mm nozzle, 1.6 mm minimum wall.

// UNVERIFIED: Bench fixture: Synthetic holes for automated CAD checks. No relationship to any receiver.
// UNVERIFIED: Bench fixture: Synthetic holes for automated CAD checks. No relationship to any receiver.
// WARNING: Left outer adapter: keeping solid material around the unmeasured drill area, the joint or cable paths.
// UNVERIFIED: Verify the selected 50-ohm BNC jack-to-jack bulkhead cutout, flats, thread length and nut tool against its drawing. Mount the bulkheads on the removable plate before installing the carrier.
// UNVERIFIED: This project contains a synthetic test fixture.
// RackForge modular geometry. All dimensions in mm.
// Local adapter: +X away from chassis, +Y aft, +Z up.
$fn = 32;
rf_e = 0.025;

module rf_box(w,d,h) { cube([w,d,h]); }

module rf_x_bore(x,y,z,d,length,facets=$fn) {
    translate([x,y,z]) rotate([0,90,0]) cylinder(d=d,h=length,$fn=facets);
}

module rf_y_bore(x,y,z,d,length) {
    translate([x,y,z]) rotate([-90,0,0]) cylinder(d=d,h=length);
}

// Extrude a 2D XZ outline toward the rear.
module rf_xz(points, y0, length) {
    multmatrix([[1,0,0,0],[0,0,1,y0],[0,1,0,0],[0,0,0,1]])
        linear_extrude(length, convexity=4) polygon(points);
}

module rf_rail(w, z, last, spec) {
    b=spec[0]; root=spec[1]/2; tip=spec[2]/2; first=spec[3];
    rf_xz([[w-rf_e,z-root],[w+b,z-tip],[w+b,z+tip],[w-rf_e,z+root]],first,last-first);
}

module rf_socket(w, z, last, fit, spec) {
    b=spec[0]; root=spec[1]/2+fit; tip=spec[2]/2+fit;
    rf_xz([[w-b,z-tip],[w+fit+rf_e,z-root],[w+fit+rf_e,z+root],[w-b,z+tip]],
        -rf_e,last+fit+rf_e);
    // Lead-in at the open end, fading to the nominal slot after 2 mm.
    hull() {
        rf_xz([[w-b,z-tip-0.45],[w+fit+rf_e,z-root-0.45],[w+fit+rf_e,z+root+0.45],[w-b,z+tip+0.45]],-rf_e,rf_e*2);
        rf_xz([[w-b,z-tip],[w+fit+rf_e,z-root],[w+fit+rf_e,z+root],[w-b,z+tip]],2,rf_e);
    }
}

module rf_device_holes(w, holes) {
    for (hole=holes) {
        rf_x_bore(-rf_e, hole[0], hole[1], hole[2], w+2*rf_e);
        if (len(hole)>4 && hole[4]>0) {
            if (len(hole)>5 && hole[5]>0)
                translate([w-hole[4],hole[0],hole[1]]) rotate([0,90,0])
                    cylinder(d1=hole[2],d2=hole[3]+2*rf_e*tan(hole[5]/2),h=hole[4]+rf_e);
            else
                rf_x_bore(w-hole[4],hole[0],hole[1],hole[3],hole[4]+rf_e);
        }
    }
}

module rf_channel(z, depth, width, stop) {
    // Capsule-like tool with rounded root and a wider mouth at each end.
    inset=max(0,depth-width/2);
    module section(y,flare=0) {
        translate([0,y,z]) rotate([-90,0,0]) linear_extrude(rf_e)
            union() {
                intersection() {
                    translate([inset,0]) circle(r=width/2+flare);
                    translate([-rf_e,-width]) square([depth+rf_e,2*width]);
                }
                translate([-rf_e,-width/2-flare]) square([inset+rf_e,width+2*flare]);
            }
    }
    hull() { section(-rf_e); section(stop+rf_e); }
    hull() { section(-rf_e,0.65); section(3); }
    hull() { section(stop-3); section(stop+rf_e,0.65); }
}

module rf_ear_socket(w,z,d,retention,af,nut_depth,angle,insert_d,insert_depth) {
    nut_y=3;
    if (retention == "captive") {
        rf_y_bore(w/2,-rf_e,z,d,nut_y+nut_depth+1);
        // Insert a metal hex nut from the accessible outward face.
        hull() {
            for (x=[w/2,w+rf_e])
                translate([x,nut_y,z]) rotate([-90,0,0]) rotate([0,0,angle])
                    cylinder(d=af/cos(30),h=nut_depth,$fn=6);
        }
    } else if (retention == "insert") {
        rf_y_bore(w/2,-rf_e,z,insert_d,insert_depth+rf_e);
        rf_y_bore(w/2,insert_depth-rf_e,z,d,1+rf_e);
    } else {
        // Pilot for a separately fabricated metal fastener system.
        rf_y_bore(w/2,-rf_e,z,d,4+rf_e);
    }
}

module rf_lightening(w,d,h,wall,holes) {
    // Keep solid perimeter rails and transverse pads around device screws.
    band=h/3;
    difference() {
        hull() for (y=[12,d-8], z=[band,h-band])
            rf_x_bore(wall,y,z,4,w-wall+rf_e);
        for (hole=holes)
            rf_x_bore(wall-rf_e,hole[0],hole[1],max(hole[2],hole[3])+4*wall,w-wall+3*rf_e);
    }
}

module rf_adapter(w,d,h,role,fit,rail_end,lock_y,lock_z,lock_d,spec,holes,channels,channel_w,channel_d,
    wall,ribbed,ear_z,ear_d,retention,nut_af,nut_d,nut_angle,insert_d,insert_depth) {
    difference() {
        union() {
            cube([w,d,h]);
            if (role == 1) rf_rail(w,h/2,rail_end,spec);
        }
        if (role == 2) rf_socket(w,h/2,rail_end,fit,spec);
        if (role != 0)
            for (z=lock_z) rf_x_bore(-rf_e,lock_y,z,lock_d,w+2*rf_e);
        else
            for (z=ear_z) rf_ear_socket(w,z,ear_d,retention,nut_af,nut_d,nut_angle,insert_d,insert_depth);
        rf_device_holes(w,holes);
        for (z=channels) rf_channel(z,channel_d,channel_w,d);
        if (ribbed && d>28) rf_lightening(w,d,h,wall,holes);
    }
}

module rf_bnc_cut(x,y,z,d,flat,length,double_flat=false) {
    intersection() {
        rf_y_bore(x,y,z,d,length);
        if (flat > 0 && double_flat)
            translate([x-flat,y-rf_e,z-d]) cube([2*flat,length+2*rf_e,2*d]);
        else if (flat > 0)
            translate([x-d,y-rf_e,z-d]) cube([d+flat,length+2*rf_e,2*d]);
        else
            translate([x-d,y-rf_e,z-d]) cube([2*d,length+2*rf_e,2*d]);
    }
}

module rf_ear(w,h,t,setback,adapter_w,boss_x,ear_z,ear_d,head_d,head_depth,
    rail_x,rail_spacing,rail_d,bnc_x,bnc_d,bnc_flat,channel_z,channel_w,channel_d,rail_travel=0,head_angle=0) {
    difference() {
        union() {
            cube([w,t,h]);
            if (setback > t)
                translate([0,t-rf_e,0]) cube([adapter_w,setback-t+rf_e,h]);
        }
        for (z=ear_z) {
            rf_y_bore(boss_x,-rf_e,z,ear_d,setback+2*rf_e);
            if (head_depth > 0)
                if (head_angle > 0)
                    translate([boss_x,-rf_e,z]) rotate([-90,0,0])
                        cylinder(d1=head_d+2*rf_e*tan(head_angle/2),d2=ear_d,h=head_depth+rf_e);
                else rf_y_bore(boss_x,-rf_e,z,head_d,head_depth+rf_e);
        }
        for (z=[h/2-rail_spacing/2,h/2+rail_spacing/2])
            hull() for (dx=[-rail_travel/2,rail_travel/2])
                rf_y_bore(rail_x+dx,-rf_e,z,rail_d,t+2*rf_e);
        if (!is_undef(bnc_x)) rf_bnc_cut(bnc_x,-rf_e,h/2,bnc_d,bnc_flat,t+2*rf_e);
        for (z=channel_z) rf_channel(z,channel_d,channel_w,setback);
    }
}

module rf_rear(w,h,t,run,centre,wing,wing_z,lock_y,lock_z,lock_d,port_x,bnc_d,bnc_flat,strain_relief,panel_bolt_z=[],panel_bolt_d=undef) {
    difference() {
        union() {
            translate([0,run,0]) cube([w,t,h]);
            for (x=[(w-centre)/2-wing,(w+centre)/2])
                translate([x,0,wing_z[0]]) cube([wing,run+rf_e,wing_z[1]-wing_z[0]]);
        }
        for (z=lock_z) rf_x_bore(-rf_e,lock_y,z,lock_d,w+2*rf_e);
        for (z=panel_bolt_z) rf_y_bore(w/2,run-rf_e,z,is_undef(panel_bolt_d) ? lock_d : panel_bolt_d,t+2*rf_e);
        for (x=port_x)
            rf_bnc_cut(x,run-rf_e,h/2,bnc_d,bnc_flat,t+2*rf_e);
        if (strain_relief)
            for (x=[w/2-7,w/2+7], z=[4,h-4])
                hull() for (dx=[-1.5,1.5]) rf_y_bore(x+dx,run-rf_e,z,2.8,t+2*rf_e);
    }
}

module rf_bnc_panel(w,h,t,bolt_z,bolt_d,port_x,bnc_d,bnc_flat,double_flat,strain_relief) {
    difference() {
        cube([w,t,h]);
        for (z=bolt_z) rf_y_bore(w/2,-rf_e,z,bolt_d,t+2*rf_e);
        for (x=port_x) rf_bnc_cut(x,-rf_e,h/2,bnc_d,bnc_flat,t+2*rf_e,double_flat);
        if (strain_relief)
            for (x=[w/2-7,w/2+7], z=[4,h-4])
                hull() for (dx=[-1.5,1.5]) rf_y_bore(x+dx,-rf_e,z,2.8,t+2*rf_e);
    }
}

module rf_template(d,h,holes) {
    difference() {
        cube([2,d,h]);
        for (hole=holes)
            rf_x_bore(-rf_e,hole[0],hole[1],min(2,hole[2]),2+2*rf_e);
    }
}

module rf_coupon(role,fit,w,h,d,lock_d,spec) {
    rf_adapter(w,d,h,role,fit,d-9,d-4,[h/2],lock_d,spec,[],[],0,0,1.6,false,[],0,"none",0,0,0,0,0);
}

// Assembly reference geometry.
module rf_cable(d,diameter) { rf_y_bore(0,0,0,diameter,d); }
module rf_bulkhead(body, opening, flat, panel_t, before, after, handedness=1, double_flat=false) {
    // Simplified nut and connector body sit outside the panel. Only the
    // narrower threaded shank occupies the cutout.
    rf_y_bore(0,0,0,body,before);
    rf_y_bore(0,before+panel_t,0,body,after);
    scale([handedness,1,1])
        rf_bnc_cut(0,before-rf_e,0,opening-0.15,max(0,flat-0.075),panel_t+2*rf_e,double_flat);
}
module rf_reference_nut(af,thickness,d) {
    difference() {
        rf_x_bore(0,0,0,af/cos(30),thickness,6);
        rf_x_bore(-rf_e,0,0,d,thickness+2*rf_e);
    }
}

// Illustrative fastener with a recessed driver socket. Assembly reference only.
module rf_reference_screw(axis,direction,d,length,head,head_h,tapered=false) {
    rotation = axis=="x" ? [0,90*direction,0] : [-90*direction,0,0];
    rotate(rotation) {
        translate([0,0,-rf_e]) cylinder(d=d,h=length+rf_e);
        difference() {
            translate([0,0,-head_h]) cylinder(d1=head,d2=tapered ? d : head,h=head_h);
            translate([0,0,-head_h-rf_e]) cylinder(d=head*0.45,h=head_h*0.55,$fn=6);
        }
    }
}

// Formed sheet with one vertical 90 degree bend and two tangent straight legs.
module rf_sheet_ear(w,h,t,r,leg,rail_x,rail_spacing,rail_d,travel,bnc_x,bnc_d,bnc_flat,holes) {
    bend=r+t;
    union() {
        intersection() {
            rf_ear(w,h,t,t,0,0,[],0,0,0,rail_x,rail_spacing,rail_d,bnc_x,bnc_d,bnc_flat,[],0,0,travel);
            translate([bend,0,0]) cube([w-bend,t,h]);
        }
        intersection() {
            cube([bend,bend,h]);
            translate([bend,bend,0]) difference() {
                cylinder(r=bend,h=h);
                translate([0,0,-rf_e]) cylinder(r=r,h=h+2*rf_e);
            }
        }
        difference() {
            translate([0,bend,0]) cube([t,leg-bend,h]);
            rf_device_holes(t,holes);
        }
    }
}

// Bench fixture fascia
color([0.22, 0.26, 0.32]) translate([-207.35, 6, 0.1]) rf_box(197, 2, 42);
// Synthetic Bench fixture
color([0.22, 0.26, 0.32]) translate([-207.35, 6, 0.1]) rf_box(197, 152, 42);
// Bench fixture fascia
color([0.22, 0.26, 0.32]) translate([3.35, 6, 0.1]) rf_box(204, 2, 43);
// Synthetic Bench fixture
color([0.22, 0.26, 0.32]) translate([3.35, 6, 0.1]) rf_box(204, 169, 43);
// Left outer adapter
color([0.2, 0.65, 0.77]) translate([-207.35, 6, 0.1]) mirror([1, 0, 0]) rf_adapter(10, 152, 38, 0, 0.3, 101, 177, [13, 25], 3.4, [2.5, 5, 10, 3], [[118, 11, 3.4, 6, 2], [128, 27, 3.4, 6, 2]], [4], 3.4, 3, 1.6, false, [12.73, 30.73], 3.3, "captive", 5.7, 2.7, 0, 4.2, 5);
// Left outer adapter chassis screw reference
color([0.68, 0.73, 0.78]) translate([-215.35, 124, 11.1]) rf_reference_screw("x", 1, 3, 11, 6, 2, false);
// Left outer adapter chassis screw reference
color([0.68, 0.73, 0.78]) translate([-215.35, 134, 27.1]) rf_reference_screw("x", 1, 3, 11, 6, 2, false);
// Left outer adapter RG316
color([0.92, 0.46, 0.18]) translate([-208.6, 0, 4.1]) rf_cable(158, 2.5);
// Left centre adapter
color([0.2, 0.65, 0.77]) translate([-10.35, 6, 0.1]) rf_adapter(6.7, 185, 38, 1, 0.3, 101, 177, [13, 25], 3.4, [2.5, 5, 10, 3], [[120, 11, 3.4, 6, 2], [130, 27, 3.4, 6, 2]], [4, 34], 3.4, 3, 1.6, false, [12.73, 30.73], 3.3, "captive", 5.7, 2.7, 0, 4.2, 5);
// Left centre adapter chassis screw reference
color([0.68, 0.73, 0.78]) translate([-5.65, 126, 11.1]) rf_reference_screw("x", -1, 3, 7.7, 6, 2, false);
// Left centre adapter chassis screw reference
color([0.68, 0.73, 0.78]) translate([-5.65, 136, 27.1]) rf_reference_screw("x", -1, 3, 7.7, 6, 2, false);
// Left centre adapter RG316
color([0.92, 0.46, 0.18]) translate([-9.1, 6, 4.1]) rf_cable(185, 2.5);
// Left centre adapter RG316
color([0.92, 0.46, 0.18]) translate([-9.1, 6, 34.1]) rf_cable(185, 2.5);
// Right centre adapter
color([0.2, 0.65, 0.77]) translate([3.35, 6, 0.1]) mirror([1, 0, 0]) rf_adapter(6.7, 185, 38, 2, 0.3, 101, 177, [13, 25], 3.4, [2.5, 5, 10, 3], [[118, 11, 3.4, 6, 2], [128, 27, 3.4, 6, 2]], [4, 34], 3.4, 3, 1.6, false, [12.73, 30.73], 3.3, "captive", 5.7, 2.7, 0, 4.2, 5);
// Right centre adapter chassis screw reference
color([0.68, 0.73, 0.78]) translate([-1.35, 124, 11.1]) rf_reference_screw("x", 1, 3, 7.7, 6, 2, false);
// Right centre adapter chassis screw reference
color([0.68, 0.73, 0.78]) translate([-1.35, 134, 27.1]) rf_reference_screw("x", 1, 3, 7.7, 6, 2, false);
// Right centre adapter RG316
color([0.92, 0.46, 0.18]) translate([2.1, 6, 4.1]) rf_cable(185, 2.5);
// Right centre adapter RG316
color([0.92, 0.46, 0.18]) translate([2.1, 6, 34.1]) rf_cable(185, 2.5);
// Right outer adapter
color([0.2, 0.65, 0.77]) translate([207.35, 6, 0.1]) rf_adapter(10, 169, 38, 0, 0.3, 101, 177, [13, 25], 3.4, [2.5, 5, 10, 3], [[120, 11, 3.4, 6, 2], [130, 27, 3.4, 6, 2]], [4], 3.4, 3, 1.6, false, [12.73, 30.73], 3.3, "captive", 5.7, 2.7, 0, 4.2, 5);
// Right outer adapter chassis screw reference
color([0.68, 0.73, 0.78]) translate([215.35, 126, 11.1]) rf_reference_screw("x", -1, 3, 11, 6, 2, false);
// Right outer adapter chassis screw reference
color([0.68, 0.73, 0.78]) translate([215.35, 136, 27.1]) rf_reference_screw("x", -1, 3, 11, 6, 2, false);
// Right outer adapter RG316
color([0.92, 0.46, 0.18]) translate([208.6, 0, 4.1]) rf_cable(175, 2.5);
// Left rack ear rack screw reference
color([0.68, 0.73, 0.78]) translate([-232.55, 0, 5.955]) rf_reference_screw("y", 1, 6, 12, 10.8, 2.8, false);
// Left rack ear rack screw reference
color([0.68, 0.73, 0.78]) translate([-232.55, 0, 37.705]) rf_reference_screw("y", 1, 6, 12, 10.8, 2.8, false);
// Left rack ear attachment screw reference
color([0.68, 0.73, 0.78]) translate([-212.35, 0, 12.83]) rf_reference_screw("y", 1, 3, 12, 6, 3, false);
// Left rack ear attachment screw reference
color([0.68, 0.73, 0.78]) translate([-212.35, 0, 30.83]) rf_reference_screw("y", 1, 3, 12, 6, 3, false);
// Left rack ear
color([0.2, 0.65, 0.77]) translate([-207.35, 0, 0]) mirror([1, 0, 0]) rf_ear(33.95, 43.66, 6, 6, 10, 5, [12.83, 30.83], 3.3, 6, 0, 25.2, 31.75, 7.2, undef, 13, 0, [4.1], 3.4, 3, 2, 0);
// Right rack ear rack screw reference
color([0.68, 0.73, 0.78]) translate([232.55, 0, 5.955]) rf_reference_screw("y", 1, 6, 12, 10.8, 2.8, false);
// Right rack ear rack screw reference
color([0.68, 0.73, 0.78]) translate([232.55, 0, 37.705]) rf_reference_screw("y", 1, 6, 12, 10.8, 2.8, false);
// Right rack ear attachment screw reference
color([0.68, 0.73, 0.78]) translate([212.35, 0, 12.83]) rf_reference_screw("y", 1, 3, 12, 6, 3, false);
// Right rack ear attachment screw reference
color([0.68, 0.73, 0.78]) translate([212.35, 0, 30.83]) rf_reference_screw("y", 1, 3, 12, 6, 3, false);
// Right rack ear
color([0.2, 0.65, 0.77]) translate([207.35, 0, 0]) rf_ear(33.95, 43.66, 6, 6, 10, 5, [12.83, 30.83], 3.3, 6, 0, 25.2, 31.75, 7.2, undef, 13, 0, [4.1], 3.4, 3, 2, 0);
// Centre M3 through bolt
color([0.68, 0.73, 0.78]) translate([-13.55, 183, 13.1]) rf_reference_screw("x", 1, 3, 30, 6, 3, false);
// Centre M3 nut
color([0.68, 0.73, 0.78]) translate([6.55, 183, 13.1]) rf_reference_nut(5.7, 2.7, 3);
// Centre M3 through bolt
color([0.68, 0.73, 0.78]) translate([-13.55, 183, 25.1]) rf_reference_screw("x", 1, 3, 30, 6, 3, false);
// Centre M3 nut
color([0.68, 0.73, 0.78]) translate([6.55, 183, 25.1]) rf_reference_nut(5.7, 2.7, 3);
// Compact rear plate carrier
color([0.2, 0.65, 0.77]) translate([-15.15, 178, 9.8]) rf_rear(23.3, 18.6, 4, 47, 13.7, 3.2, [0, 18.6], 5, [3.3, 15.3], 3.4, [], 13, 0, false, [3.3, 15.3], 3.4);
// Rear plate attachment screw reference
color([0.68, 0.73, 0.78]) translate([-3.5, 231.5, 13.1]) rf_reference_screw("y", -1, 3, 12, 6, 3, false);
// Rear plate attachment screw reference
color([0.68, 0.73, 0.78]) translate([-3.5, 231.5, 25.1]) rf_reference_screw("y", -1, 3, 12, 6, 3, false);
// Removable rear BNC mounting plate
color([0.2, 0.65, 0.77]) translate([-66.55, 229, 7.5]) rf_bnc_panel(126.1, 23.2, 2.5, [5.6, 17.6], 3.4, [10.6, 37.8, 88.3, 115.5], 13, 0, false, true);
// Rear BNC bulkhead envelope
color([0.68, 0.73, 0.78]) translate([-55.95, 209, 19.1]) rf_bulkhead(18, 13, 0, 2.5, 20, 20, 1, false);
// Rear BNC bulkhead envelope
color([0.68, 0.73, 0.78]) translate([-28.75, 209, 19.1]) rf_bulkhead(18, 13, 0, 2.5, 20, 20, 1, false);
// Rear BNC bulkhead envelope
color([0.68, 0.73, 0.78]) translate([21.75, 209, 19.1]) rf_bulkhead(18, 13, 0, 2.5, 20, 20, 1, false);
// Rear BNC bulkhead envelope
color([0.68, 0.73, 0.78]) translate([48.95, 209, 19.1]) rf_bulkhead(18, 13, 0, 2.5, 20, 20, 1, false);
