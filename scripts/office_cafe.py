"""Editable cafe equipment, tableware, food and foliage in office units."""
from math import cos, pi, sin, tau


def build(add):
    from office_models import lathe, loft

    # A narrow petiole opens into a broad cupped blade. Vary its pitch
    # and roll when assembling the rosette in the room.
    points, faces = [], []
    for i, (t, width) in enumerate([(0, 1.2), (.14, 1.6), (.28, 6.5), (.5, 11.3),
                                    (.73, 12), (.92, 8.4), (.994, 4), (1, .5)]):
        for j in range(10):
            a = tau*j/10
            x = width*sin(a)
            z = 11*t*t+width*(.23*cos(a)+.19*abs(sin(a)))
            points.append((x, 61*t, z))
            if i:
                k, n = i*10+j, i*10+(j+1) % 10
                faces.append((k-10, n-10, n, k))
    faces += [tuple(reversed(range(10))), tuple(range(70, 80))]
    add('blade', points, faces, levels=1)
    lathe('stoneware', [(.01, 0), (12, 0), (14, .8), (17.6, 7), (19.2, 23),
                        (18.8, 31), (18.3, 32), (16.1, 32), (15.6, 31), (15.2, 26),
                        (.01, 26)], steps=12)
    lathe('coffeeCup', [(.01, 0), (6, 0), (7.7, 1.1), (8.5, 4), (8.5, 16.8),
                        (8.35, 18), (7.1, 18), (6.95, 16.8), (6.8, 2), (.01, 2)], steps=10)

    # D-shaped handle, swept from the upper attachment to the lower one.
    points, faces = [], []
    for i in range(11):
        a = pi*i/10
        for j in range(8):
            b = tau*j/8
            points.append((7+(7+1.38*cos(b))*sin(a),
                           9.7+(5.3+1.38*cos(b))*cos(a), 1.5*sin(b)))
            if i:
                k, n = i*8+j, i*8+(j+1) % 8
                faces.append((k-8, n-8, n, k))
    add('ear', points, faces, levels=0)

    # Inset basin has a folded lip and falls twelve units to the drain.
    loft('basin', [(0, 30, 22, 0, 0), (1.3, 30, 22, 0, 0),
                   (1.6, 27, 19, 0, 0), (1, 26, 18, 0, 0),
                   (-10, 24, 16, 0, 0), (-11, 21, 13, 0, 0),
                   (-11.5, .05, .05, 0, 0)], steps=16, power=.34)
    loft('espresso', [(0, .01, .01, 0, 0), (0, 27, 21, 0, 0), (1, 31, 24, 0, 0),
                      (4, 32, 25, 0, 0), (20, 31, 25, 0, 0),
                      (22, 29, 23, 0, 0), (22, .01, .01, 0, 0)],
         steps=16, power=.22)

    # Turned maple seat with a recessed saddle and a chamfer underneath.
    lathe('saddle', [(.01, 0), (19, 0), (23, 2), (23.4, 7), (22, 9),
                     (19, 9), (12, 7), (.01, 6.7)], steps=12)
    lathe('footrail', [(18+1.6*sin(a*pi/4), -1.6*cos(a*pi/4))
                       for a in range(9)], steps=24, levels=0)

    # Raised, irregular bread crust around a shallow centre.
    lathe('focaccia', [(.01, 0), (22, 0), (25, .5), (26.5, 3),
                       (25.5, 7), (22, 7.5), (21, 4), (.01, 4)], steps=14)

    # A single polished worktop. The sink aperture continues through the
    # underside so the counter never occludes the sides or drain of the bowl.
    outside = [(-118, -49), (-118, 49), (118, 49), (118, -49)]
    inside = [(37, 3), (37, 41), (91, 41), (91, 3)]
    verts = [(x, y, z) for y in (-7, 0) for x, z in outside+inside]
    faces = []
    for i in range(4):
        j = (i+1) % 4
        faces.extend([(i, j, j+8, i+8), (i+4, i+12, j+12, j+4),
                      (i, i+4, j+4, j), (i+8, j+8, j+12, i+12)])
    slab = add('worktop', verts, faces, levels=0)
    edge = slab.modifiers.new('Eased edges', 'BEVEL')
    edge.width, edge.segments = 1.6, 3
