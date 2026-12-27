"""Blender background bake of local hanging cloth samples for Studio 3.

Run from the project root with npm run studio3:drape. The four shells are
separate approximations. Only the depth of the folds is retained so artwork
stays registered in the plane used for the cutting template.
"""
from math import cos, sin, pi, isfinite
import json
from pathlib import Path

import bpy


def simulate(name, width, height, stiffness, mass, gather):
    # Vertex grid in metres. Positive Z points up in Blender, -Y at the viewer.
    scene = bpy.context.scene
    scene.frame_set(1)
    cols, rows = 32, 40
    step = cols + 1
    points, quads = [], []
    for row in range(rows + 1):
        for col in range(cols + 1):
            u, v = col / cols - 0.5, row / rows
            waves = sin(8 * pi * u + v) + 0.44 * cos(14 * pi * u - 1.7 * v)
            points.append((width*u, width*0.005*waves, height*(1-v)))
            i = len(points) - 1
            if row and col:
                quads.append((i-step-1, i-1, i, i-step))

    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], quads)
    mesh.update()
    fabric = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(fabric)
    anchors = fabric.vertex_groups.new(name="Support")
    anchors.add(list(range(step)), 1.0, "REPLACE")
    fabric.shape_key_add(name="Rest")
    pinch = fabric.shape_key_add(name="Gather")
    for i in range(step):
        u = i / cols - 0.5
        pinch.data[i].co.x *= 1 - gather
        pinch.data[i].co.y += 0.009 * sin(6*pi*u)
    for frame, value in [(1, 0), (13, 1)]:
        pinch.value = value
        pinch.keyframe_insert(data_path="value", frame=frame)
    solver = fabric.modifiers.new("Hanging cloth", 'CLOTH')
    solver.collision_settings.use_collision = False
    s = solver.settings
    s.quality = 7
    s.mass = mass
    s.bending_stiffness = stiffness
    s.tension_stiffness = 65
    s.compression_stiffness = 30
    s.shear_stiffness = 18
    s.vertex_group_mass = anchors.name
    s.pin_stiffness = 1
    s.air_damping = 4
    # Evaluate every frame in order so Blender integrates gravity and bending.
    for frame in range(1, 41):
        scene.frame_set(frame)
    obj = fabric.evaluated_get(bpy.context.evaluated_depsgraph_get())
    coords = [v.co.copy() for v in obj.data.vertices]
    assert len(coords) == len(points)
    depth = []
    for row in range(rows + 1):
        line = [p.y for p in coords[row*step:(row+1)*step]]
        mean = sum(line) / step
        # Retain local folds separately from the large-scale garment volume.
        depth += [round((y-mean)*10000) for y in line]
    assert all(isfinite(x) for x in depth) and 30 < max(depth)-min(depth) < 1800
    print(name, "range in mm", min(depth)/10, max(depth)/10)
    bpy.data.objects.remove(fabric, do_unlink=True)
    return dict(width=round(width*1000), cols=cols, rows=rows, depth=depth)


def bake():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    samples = {}
    for args in [
        ('hoodie', .61, .59, 1.25, .15, .16),
        ('tee', .49, .57, .35, .09, .14),
        ('leg', .25, .76, 2.8, .22, .085),
        ('bag', .38, .42, 2.2, .18, .125),
    ]:
        samples[args[0]] = simulate(*args)
    target = Path('app/studio3/preview/drape.json')
    target.write_text(json.dumps(samples, separators=(',', ':'))+'\n')


bake()
