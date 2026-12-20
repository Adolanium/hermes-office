"""Turned hardware, handrails, mouldings and desk accessories."""
from math import sin, cos, pi
from office_models import rounded, lathe, loft


def build(add):
    # A continuous rebated rail with moulded lips, sized around the artwork.
    def frame(name, w, h, thickness, depth):
        points, faces = [], []
        section = [(0,.12),(0,.78),(.10,.94),(.18,1),(.45,1),(.76,.78),
                   (.85,.91),(.97,.90),(1,.79),(1,0),(.15,0)]
        for inset,t in section:
            r = max(.55,min(w,h)*.054-inset*thickness*.46)
            for i,(dx,dy) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]):
                for j in range(5):
                    a=(i+j/4)*pi/2
                    points.append(((w/2-inset*thickness-r)*dx+r*cos(a),
                                   (h/2-inset*thickness-r)*dy+r*sin(a),depth*(t-.5)))
        for i in range(len(section)):
            a=i*20
            b=(i+1)%len(section)*20
            for j in range(20):
                k=(j+1)%20
                faces.append((a+j,a+k,b+k,b+j))
        add(name,points,faces,0)

    frame('walnutFrame',89,114,6,14)
    frame('chartFrame',134,90,6,12)
    frame('corkFrame',142,107,6,14)
    frame('casement',142,111,6,12)
    frame('printFrame',128,99,6,10)
    rounded('stoneSill',154,7,24,2.4)
    rounded('mullion',6,148,7,1.15)
    rounded('rail',8,8,11,1.4)
    rounded('doorStile',9,158,14,1.5)
    rounded('doorHead',104,10,14,1.5)
    rounded('doorPanel',84,148,6,1.4)
    rounded('cornerCap',32,9,36,2.4)
    rounded('baseCap',43,8,43,2.5)
    rounded('entryMat',116,5,45,2.4)
    rounded('ticket',40,53,2,.95)
    rounded('keycap',4.35,1.5,4.35,.68)
    rounded('stationery',3,20,3,.7)
    rounded('book',39,7,34,1.5)
    loft('slice',[(-10,0,0,0,0),(-10,1,1.4,0,0),(-8,2,2,0,0),
                  (8,11,2.4,0,0),(11,12,2.4,0,0),(11,0,0,0,0)],12,power=.38)
    rounded('tank',76,46,36,4)
    rounded('tankRim',78,7,38,2)
    rounded('parcel',40,27,29,1.5)
    lathe('peg',[(0,0),(2,0),(2,2),(3,3),(3,4.5),(2.6,5),(0,5)],12,0)
    lathe('pull',[(0,-17.5),(2,-17.5),(2.8,-16.5),(2.8,-13),
                  (2.35,-12),(2.35,12),(2.8,13),(2.8,16.5),(2,17.5),(0,17.5)],12,0)
    lathe('deskLight',[(0,0),(8,0),(9,.6),(9,2),(8,3),(3,4),(1.7,6),
                        (1.7,25),(4,27),(4,30),(0,30)],16,0)
    lathe('linenShade',[(10,-10),(13,-10),(13,-8),(9,9),(9,10),
                         (8,10),(8,9),(12,-9),(10,-10)],24,0)
    lathe('coffeeSaucer',[(0,0),(14,0),(18,1),(21,3),(21,4),(19,4),
                           (15,2),(12,1.7),(0,1.7)],20,0)
    lathe('handleHub',[(0,0),(5,0),(5,1.5),(4,3),(2,4),(2,8),(0,8)],16,0)
