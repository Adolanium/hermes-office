"""Upholstered furniture and workstation fittings in office coordinates."""
from math import cos, sin, tau, copysign


def squircle(x, power):
    return copysign(abs(x)**power, x)


def upholstery(width, height, depth, back=False):
    """Crowned pads with a soft welt around the box edge."""
    profile = [
        (-.50,.06), (-.46,.81), (-.38,.96), (-.12,.998),
        (-.045,.987), (0,1.014), (.045,.987), (.26,.985),
        (.39,.953), (.48,.78), (.50,.05)]
    rows = []
    for y, size in profile:
        row = []
        for i in range(20):
            a = tau*i/20
            x = squircle(sin(a),.42)*size
            z = squircle(cos(a),.47)*size
            # Seat bolsters rise gently at the sides. Back pads are turned
            # upright, with the crown facing toward the person sitting.
            lift = (x**4-.4)*max(0,y)*height*.17
            u = width*x/2
            v = height*y + lift
            w = depth*z/2
            row.append((u,-w,v+w*.14) if back else (u,v,w))
        rows.append(row)
    return rows


def shell():
    """Continuous seat pan and back, tracing the lumbar support."""
    rows=[]
    # seat height, front to back, half width, half thickness, tangent angle
    for y,z,width,r,angle in [
        (23,24,14,.3,0), (23,23,21,3,0), (23,19,24,5.4,0),
        (22,5,24,5.8,0), (22,-12,23,5.7,.10), (24,-20,22,5,.6),
        (30,-24,22,5,1.35), (39,-24,22,6,1.56),
        (55,-28,25,6,1.29), (70,-32,25,7,1.44),
        (76,-33,22,6,1.47), (80,-33,18,3,1.47),
        (81,-33,13,.4,1.47)]:
        row=[]
        for i in range(20):
            a=tau*i/20
            u=squircle(sin(a),.65)
            v=squircle(cos(a),.66)*r + (3+y*.04)*u**4
            row.append((width*u,y+v*cos(angle),z+v*sin(angle)))
        rows.append(row)
    return rows


def build(add):
    from office_models import lathe, loft, rounded

    def pad(name, rows):
        steps = len(rows[0])
        faces = [tuple(reversed(range(steps)))]
        for i in range(len(rows)-1):
            for j in range(steps):
                a, b = i*steps+j, i*steps+(j+1)%steps
                faces.append((a,b,b+steps,a+steps))
        faces.append(tuple(range((len(rows)-1)*steps,len(rows)*steps)))
        add(name, [p for row in rows for p in row], faces, levels=0)

    pad('taskSeat', shell())
    pad('seatPad', upholstery(118,23,81))
    pad('seatBack', upholstery(118,34,72,True))
    pad('sofaArm', upholstery(29,73,112))
    # A soft pillow with the corners pulled outward and a pinched edge.
    pillow = upholstery(56,34,56,True)
    pad('pillow', [[(x*(1+.13*(y/28)**4), y*(1+.13*(x/28)**4),
                      z*(1-.32*(x*y/784)**2)) for x,y,z in row] for row in pillow])
    # Oval meeting table with a rolled timber edge and recessed skirt.
    loft('ovalTop', [(h,w,d,0,0) for h,w,d in [
        (55,0,0),(55,47,107),(56,54,114),(58,55,115),(65,55,115),
        (67,54,114),(67,50,111),(67,0,0)]], steps=24, levels=1, power=.81)
    lathe('roundTop', [(0,43),(47,43),(50,44),(51,47),(51,52),(50,53.5),(46,53.5),(0,53.5)],
          steps=24, levels=1)
    loft('oakLeg', [(0,0,0,0,0),(0,4,4,0,0),(2,4,4,0,0),(44,5.7,5.7,0,0),(51,6,6,0,0),(51,0,0,0,0)],
         steps=12,levels=0,power=.42)
    rounded('deskTop',112,10,157,4.4)
    rounded('display',72,49,5.5,2.4)
    rounded('keyboard',23,4,62,1.8)
    rounded('sofaBase',290,34,103,10)
    loft('organizer', [(y,w,w*.9,0,0) for y,w in [
        (0,0),(0,9),(1,9.3),(19,10),(20,10),(20,8.4),(18,8.4),(4,7.9),(4,0)]],
        steps=16,levels=0,power=.36)
