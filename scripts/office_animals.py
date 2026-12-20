"""Office cat, movable keepsakes and the toy drawer. Units match the floor."""
from math import cos, sin, tau

from office_models import loft as open_loft, rounded


def loft(name, rows, steps, power=1):
    def cap(row):
        y, _, _, x, z = row
        return y, 0, 0, x, z
    open_loft(name, [cap(rows[0]), *rows, cap(rows[-1])], steps=steps, power=power)


def lathe(name, profile, steps):
    loft(name, [(y, r, r, 0, 0) for r, y in profile], steps)



def build(add):
    # One inflated vinyl panel. The poles and seams coincide on all eight copies.
    points, faces = [], []
    for i in range(21):
        a = tau * (.25 - i/40)
        for j in range(9):
            b = j*tau/64
            radius = 34.4 + .9*sin(j*tau/16)*cos(a)
            points.append((radius*sin(b)*cos(a), radius*sin(a), radius*cos(b)*cos(a)))
            if i and j:
                k = len(points)-1
                faces.append((k-10,k-1,k,k-9))
    add('vinylPanel', points, faces, 0)
    lathe('iceSheet', [(0,-1),(184,-1),(223,-1),(248,0),(243,1),(199,1),(0,1)], 24)

    # Wide haunches above a flat belly, with a slight lean into the forepaws.
    loft('tabbyBack', [
        (-17, 17, 16, -2, 0), (-15, 27, 23, 0, 0),
        (-6, 33, 28, 0, 0), (6, 32, 26, 1, -1),
        (16, 25, 19, 3, -3), (20, 12, 11, 4, -3),
        (20, 4, 4, 4, -3)], steps=12, power=.85)
    loft('tabbyHead', [
        (-17, 8, 8, 0, 3), (-14, 19, 13, 0, 3),
        (-6, 24, 18, 0, 1), (1, 23, 18.5, 0, 0),
        (12, 19, 16, 0, -1), (17, 13, 11, 0, -1),
        (18, 5, 5, 0, -1)], steps=14, power=.84)
    loft('tabbyEar', [
        (-7, 10, 7, 0, 0), (-3, 10, 6.5, 0, 0),
        (4, 7, 4, 0, 0), (11, 2.6, 1.8, 0, -1),
        (12, .8, .8, 0, -1)], steps=8)
    # Sweep a tapered tail around the haunch. Each station follows the
    # horizontal tangent so the curl does not pinch or intersect itself.
    path = [(25, 4, -16, 3), (32, 3, -11, 7), (35, 0, 2, 7.5),
            (32, -3, 13, 7), (24, -5, 21, 6.8), (12, -6, 24, 6.4),
            (3, -6, 23, 6), (-2, -5, 21, 5), (-5, -4, 20, 2)]
    points, faces = [], []
    for i, (x, y, z, r) in enumerate(path):
        a, b = path[max(0, i-1)], path[min(len(path)-1, i+1)]
        dx, dz = b[0]-a[0], b[2]-a[2]
        length = (dx*dx + dz*dz)**.5
        for j in range(8):
            angle = tau*j/8
            points.append((x+r*cos(angle)*dz/length, y+r*sin(angle), z-r*cos(angle)*dx/length))
            if i:
                u, v = 8*i+j, 8*i+(j+1)%8
                faces.append((u-8, v-8, v, u))
    faces += [tuple(reversed(range(8))), tuple(range(len(points)-8, len(points)))]
    add('tabbyCurl', points, faces)

    # Rolled lips, tapered sides and a recessed open top.
    lathe('paperBin', [(10, 0), (13, 0), (14, 2), (18, 33), (19, 35),
                       (19, 37), (16, 38), (15, 36), (15, 33), (13, 26)], steps=9)
    lathe('fanStand', [(15, 0), (21, 1), (22, 4), (20, 7), (8, 9),
                       (5, 11), (3, 28), (4, 42)], steps=9)
    loft('fanBlade', [
        (0, 2, 1, 0, 0), (6, 5, 1, 1, 0), (14, 7, 1.4, 3, 0),
        (18, 6, 1, 0, 0), (21, 2, 1, -3, 0)], steps=6)
    lathe('bellDome', [(26, 8), (32, 9), (32, 13), (29, 14), (28, 21),
                        (24, 29), (16, 35), (6, 38), (3, 38)], steps=10)
    lathe('toySaucer', [(9, -17), (44, -14), (58, -9), (68, -1),
                          (67, 4), (56, 8), (35, 15), (20, 15)], steps=12)
    loft('mouseBody', [
        (1, 10, 7, -3, 0), (4, 20, 12, 0, 0), (10, 23, 14, 0, 0),
        (15, 20, 13, -1, 0), (22, 14, 10, -5, 0), (25, 7, 4, -6, 0)], steps=8)
    rounded('printerShell', 98, 24, 69, 5)
