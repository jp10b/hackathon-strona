"""
Generator makiety sali lekcyjnej dla widoku szkoły 3D.

Uruchom w Blenderze (5.x):  exec(open(".../blender/classroom.py").read())
Wynik:                       public/models/classroom.glb

Współrzędne w kodzie poniżej są w układzie three.js (Y w górę, kamera od +Z),
żeby łatwo było je zestawić z SchoolScene.tsx. Funkcja B() zamienia je na Blendera.

Węzły, którymi steruje strona (nazwy muszą się zgadzać z SchoolScene.tsx):
  Sash_L, Sash_R        – skrzydła okna, obrót wokół Y (zawias)
  Blind_0 … Blind_8     – lamele żaluzji zewnętrznej, od góry
  Radiator              – kaloryfer (materiał "Radiator" dostaje emissive)
  Fan_Rotor             – wirnik wentylatora, obrót wokół Y
  Student               – wzór ucznia (biodra w 0,0,0, patrzy w -X);
                          materiały "Shirt" i "Hair" są przekolorowywane
"""

import bpy, bmesh, math, random, os
from mathutils import Vector, Matrix, Euler

HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in dir() else None
OUT = os.environ.get(
    "CLASSROOM_OUT",
    os.path.join(HERE or os.getcwd(), "..", "public", "models", "classroom.glb"),
)
EXPORT = os.environ.get("CLASSROOM_EXPORT", "1") == "1"

rnd = random.Random(20261212)

# ---------- wymiary (zgodne z SchoolScene.tsx) -----------------------------------
SIZE = 4.4
HALF = SIZE / 2
WALL_H = 2.2
WALL_T = 0.15
FY = 0.1  # wierzch podłogi
TOP = FY + WALL_H  # 2.3
IN_BACK = -HALF + WALL_T  # -2.05  wewnętrzne lico tylnej ściany (z)
IN_LEFT = -HALF + WALL_T  # -2.05  wewnętrzne lico lewej ściany (x)
WIN = dict(x0=-1.0, x1=1.0, y0=0.85, y1=1.95)

DESK_X = (-0.45, 0.5, 1.45)  # rzędy ławek (uczniowie patrzą w -X, na tablicę)
DESK_Z = (-0.78, 0.82)
DESK_H = 0.68
SEAT_H = 0.40
CHAIR_DX = 0.42
SEAT_DZ = 0.25


def B(x, y, z):
    """three.js -> Blender"""
    return Vector((x, -z, y))


# ---------- sprzątanie -----------------------------------------------------------
def reset():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.curves, bpy.data.cameras, bpy.data.lights):
        for d in list(coll):
            if d.users == 0 or True:
                coll.remove(d)
    for c in list(bpy.data.collections):
        bpy.data.collections.remove(c)


reset()
COL = bpy.data.collections.new("Classroom")
bpy.context.scene.collection.children.link(COL)
PREVIEW = bpy.data.collections.new("Preview")
bpy.context.scene.collection.children.link(PREVIEW)

# ---------- materiały ------------------------------------------------------------
MATS = {}


def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c) + (1.0,)


def M(name, hexc, rough=0.6, metal=0.0, emit=None, alpha=None, sheen=0.0):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = srgb(hexc)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = srgb(emit[0])
        b.inputs["Emission Strength"].default_value = emit[1]
    if alpha is not None:
        b.inputs["Alpha"].default_value = alpha
        try:
            m.surface_render_method = "BLENDED"
        except Exception:
            m.blend_method = "BLEND"
    m.diffuse_color = srgb(hexc)
    MATS[name] = m
    return m


# paleta: dąb, szałwia, krem, terakota, musztarda, granat atramentowy
OAK = M("Oak", "#C29466", 0.55)
OAK_DARK = M("OakDark", "#8A6142", 0.6)
WALNUT = M("FloorBase", "#5E4331", 0.7)
BIRCH = M("Birch", "#E4CDA6", 0.5)
STEEL = M("Steel", "#33363A", 0.45, 0.6)
CHROME = M("Chrome", "#C9C9C4", 0.25, 1.0)
BRASS = M("Brass", "#C59A4A", 0.3, 1.0)
FACADE = M("Facade", "#E3D5BF", 0.9)
PAINT = M("WallPaint", "#F2ECE1", 0.92)
SAGE = M("Sage", "#7C9783", 0.8)
SAGE_DARK = M("SageDark", "#5F7A67", 0.8)
CREAM = M("Cream", "#F5F0E6", 0.55)
STONE = M("Stone", "#E6DFD2", 0.6)
BOARD = M("Chalkboard", "#2E463B", 0.92)
CHALK = M("Chalk", "#EEEDE6", 1.0)
CHALK_Y = M("ChalkYellow", "#F2D67A", 1.0)
CHALK_P = M("ChalkPink", "#EFA9A0", 1.0)
FELT = M("Felt", "#3A3A3C", 1.0)
GLASS = M("Glass", "#CFE4EC", 0.05, 0.0, alpha=0.28)
FRAME = M("WindowFrame", "#2C3035", 0.5, 0.3)
RADIATOR = M("Radiator", "#EFECE6", 0.35)
BLIND = M("Blind", "#D9CFBC", 0.5, 0.2)
CORK = M("Cork", "#C29A6B", 1.0)
TERRACOTTA = M("Terracotta", "#C8643B", 0.75)
MUSTARD = M("Mustard", "#E2A73A", 0.6)
INK = M("Ink", "#34506E", 0.6)
ROSE = M("Rose", "#D98B83", 0.7)
TEAL = M("Teal", "#3F7F7A", 0.6)
PLUM = M("Plum", "#6E4A63", 0.65)
PAPER = M("Paper", "#FAF7F0", 0.9)
SOIL = M("Soil", "#3D2D22", 1.0)
LEAF = M("Leaf", "#4C7A46", 0.55)
LEAF2 = M("LeafLight", "#6E9B57", 0.55)
LEAF3 = M("LeafDark", "#355D3A", 0.55)
CERAMIC = M("Ceramic", "#F4F1EA", 0.35)
CLOCKFACE = M("ClockFace", "#FBF8F1", 0.5)
OCEAN = M("Ocean", "#7FB2C4", 0.6)
LAND = M("Land", "#E8D9A8", 0.8)
LAND2 = M("LandGreen", "#9DBB84", 0.8)
SHADE = M("LampShade", "#E2A73A", 0.5)
BULB = M("Bulb", "#FFF4D6", 0.3, emit=("#FFE3A8", 4.0))
SCREEN = M("Screen", "#1E2A33", 0.25, emit=("#5A8FB0", 0.6))
RED = M("AppleRed", "#C23B2E", 0.4)

# ubrania uczniów (Shirt i Hair kolorowane na stronie)
SHIRT = M("Shirt", "#C8643B", 0.75)
SKIN = M("Skin", "#EBC4A0", 0.7)
HAIR = M("Hair", "#4A3427", 0.8)
PANTS = M("Pants", "#3B4A5E", 0.8)
SHOE = M("Shoe", "#F1EEE8", 0.6)

FLOOR_MATS = [
    M("Floor1", "#C99A66", 0.62),
    M("Floor2", "#BB8A57", 0.62),
    M("Floor3", "#D3A874", 0.62),
    M("Floor4", "#B07D4D", 0.62),
]
BOOK_MATS = [TERRACOTTA, MUSTARD, INK, SAGE_DARK, ROSE, TEAL, PLUM, CREAM, OAK_DARK]
CHAIR_MATS = [TERRACOTTA, MUSTARD, SAGE, INK]

# ---------- budowanie siatek -----------------------------------------------------
STATIC = []


def autosmooth(bm, deg=40):
    for f in bm.faces:
        f.smooth = True
    lim = math.radians(deg)
    for e in bm.edges:
        if len(e.link_faces) == 2:
            e.smooth = e.calc_face_angle(0) < lim
        else:
            e.smooth = False


def obj_from_bm(name, bm, m, loc, rot=(0, 0, 0), static=True, smooth=40, coll=None):
    if smooth is not None:
        autosmooth(bm, smooth)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if isinstance(m, (list, tuple)):
        for mm in m:
            me.materials.append(mm)
    else:
        me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    (coll or COL).objects.link(o)
    o.location = loc
    o.rotation_euler = Euler(rot, "XYZ")
    if static:
        STATIC.append(o)
    return o


def add_bevel(o, w, seg=3):
    md = o.modifiers.new("Bevel", "BEVEL")
    md.width = w
    md.segments = seg
    md.limit_method = "ANGLE"
    md.angle_limit = math.radians(50)
    md.harden_normals = True
    md.use_clamp_overlap = True
    return o


def box(name, w, h, d, x, y, z, m, bevel=0.0, seg=3, yaw=0.0, rx=0.0, rz=0.0, static=True):
    """w wzdłuż X, h wzdłuż Y (góra), d wzdłuż Z – wszystko w układzie three.js."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
    o = obj_from_bm(name, bm, m, B(x, y, z), (rx, -rz, yaw), static)
    if bevel > 0:
        add_bevel(o, bevel, seg)
    return o


def cyl(name, r, h, x, y, z, m, seg=24, r2=None, rot=(0, 0, 0), static=True, bevel=0.0):
    """walec pionowy (oś Y w three); rot podany w układzie Blendera"""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
    o = obj_from_bm(name, bm, m, B(x, y, z), rot, static)
    if bevel > 0:
        add_bevel(o, bevel, 2)
    return o


def sphere(name, r, x, y, z, m, seg=20, scale=(1, 1, 1), rot=(0, 0, 0), static=True):
    """scale podane jak w three: (x, y, z)"""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=max(6, seg // 2), radius=r)
    bmesh.ops.scale(bm, vec=(scale[0], scale[2], scale[1]), verts=bm.verts)
    return obj_from_bm(name, bm, m, B(x, y, z), rot, static, smooth=80)


def tube(name, p1, p2, r, m, seg=12, static=True, caps=True):
    """walec między dwoma punktami (three)"""
    a, b = B(*p1), B(*p2)
    d = b - a
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=seg, radius1=r, radius2=r, depth=d.length)
    q = d.to_track_quat("Z", "Y")
    return obj_from_bm(name, bm, m, (a + b) / 2, q.to_euler(), static)


def capsule(name, p1, p2, r, m, seg=14, static=True):
    a, b = B(*p1), B(*p2)
    d = b - a
    L = d.length
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=9, radius=r)
    for v in bm.verts:
        v.co.z += L / 2 if v.co.z > 0 else -L / 2
    q = d.to_track_quat("Z", "Y")
    return obj_from_bm(name, bm, m, (a + b) / 2, q.to_euler(), static, smooth=80)


def leaf(name, x, y, z, length, width, yaw, pitch, m, curl=0.25, static=True):
    """liść: spłaszczona elipsa wygięta w łódkę, nasada w (x,y,z), rośnie w kierunku yaw/pitch"""
    bm = bmesh.new()
    nu, nv = 9, 5
    verts = []
    for i in range(nu + 1):
        t = i / nu
        row = []
        half = width / 2 * math.sin(math.pi * min(1, t * 1.05)) ** 0.8
        for j in range(nv + 1):
            s = j / nv * 2 - 1
            u = t * length
            v = s * half
            h = -curl * (s * s) * half + 0.12 * length * math.sin(math.pi * t) * 0.5
            row.append(bm.verts.new((u, v, h)))
        verts.append(row)
    for i in range(nu):
        for j in range(nv):
            bm.faces.new((verts[i][j], verts[i + 1][j], verts[i + 1][j + 1], verts[i][j + 1]))
    # grubość, żeby liść był widoczny z obu stron
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    ret = bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.004)
    o = obj_from_bm(name, bm, m, B(x, y, z), (0, -pitch, yaw), static, smooth=70)
    return o


def text_mesh(name, body, size, m, loc3, rot_matrix, extrude=0.0, align="CENTER", static=True):
    cu = bpy.data.curves.new(name + "_c", type="FONT")
    cu.body = body
    cu.size = size
    cu.align_x = align
    cu.align_y = "CENTER"
    cu.extrude = extrude
    tmp = bpy.data.objects.new(name + "_tmp", cu)
    COL.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    bpy.data.objects.remove(tmp, do_unlink=True)
    bpy.data.curves.remove(cu)
    me.materials.clear()
    me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    COL.objects.link(o)
    o.matrix_world = Matrix.Translation(B(*loc3)) @ rot_matrix.to_4x4()
    if static:
        STATIC.append(o)
    return o


# orientacje płaskich rzeczy na ścianach
FACE_PX = Matrix(((0, 0, 1), (1, 0, 0), (0, 1, 0)))  # lico w +X (lewa ściana)
FACE_PZ = Matrix.Rotation(math.radians(90), 3, "X")  # lico w +Z (tylna ściana)


def join(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.convert(target="MESH")
    if len(objs) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    o.data.name = name
    return o


def set_origin(o, p_blender):
    bpy.context.view_layer.update()  # matrix_world musi odpowiadać bieżącej rotacji
    off = Vector(p_blender) - o.matrix_world.translation
    inv = o.matrix_world.to_3x3().inverted()
    o.data.transform(Matrix.Translation(-(inv @ off)))
    o.matrix_world.translation = Vector(p_blender)


def take(objs):
    """wyjmij z listy STATIC (dla obiektów ruchomych)"""
    for o in objs:
        if o in STATIC:
            STATIC.remove(o)
    return objs


# =================================================================================
# PODŁOGA – jodełka dębowa
# =================================================================================
def build_floor():
    box("floor_base", SIZE, FY - 0.012, SIZE, 0, (FY - 0.012) / 2, 0, WALNUT)

    bm = bmesh.new()
    L, W, T, gap = 0.42, 0.07, 0.012, 0.0022
    c = s = math.sqrt(0.5)
    R = HALF + 0.45
    weights = [0.34, 0.3, 0.2, 0.16]

    def plank(x0, y0, w, h):
        cx, cy = x0 + w / 2, y0 + h / 2
        X, Z = cx * c - cy * s, cx * s + cy * c
        if abs(X) > R or abs(Z) > R:
            return
        pts = [(x0 + gap, y0 + gap), (x0 + w - gap, y0 + gap), (x0 + w - gap, y0 + h - gap), (x0 + gap, y0 + h - gap)]
        rot = [(u * c - v * s, u * s + v * c) for u, v in pts]
        jitter = rnd.uniform(-0.0012, 0.0)
        bot = [bm.verts.new((px, -pz, FY - T)) for px, pz in rot]
        top = [bm.verts.new((px, -pz, FY + jitter)) for px, pz in rot]
        mi = rnd.choices(range(4), weights)[0]
        faces = [bm.faces.new(top), bm.faces.new(bot[::-1])]
        for i in range(4):
            j = (i + 1) % 4
            faces.append(bm.faces.new((bot[i], bot[j], top[j], top[i])))
        for f in faces:
            f.material_index = mi

    for i in range(-90, 90):
        for j in range(-10, 10):
            ox, oy = i * W + j * L, i * W - j * L
            plank(ox, oy, L, W)
            plank(ox + L, oy + W - L, W, L)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for co, no in [((HALF, 0, 0), (1, 0, 0)), ((-HALF, 0, 0), (-1, 0, 0)), ((0, HALF, 0), (0, 1, 0)), ((0, -HALF, 0), (0, -1, 0))]:
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-6, plane_co=co, plane_no=no, clear_outer=True)
    obj_from_bm("floor_planks", bm, FLOOR_MATS, B(0, 0, 0), smooth=None)

    # dębowe listwy przykrywające krawędzie przekroju (przód i prawa strona)
    box("floor_nose_front", SIZE, 0.03, 0.035, 0, FY + 0.002, HALF - 0.0175, OAK_DARK, bevel=0.006)
    box("floor_nose_right", 0.035, 0.03, SIZE, HALF - 0.0175, FY + 0.002, 0, OAK_DARK, bevel=0.006)


# =================================================================================
# ŚCIANY – elewacja, farba, boazeria w szałwii, listwy, dębowe zwieńczenie
# =================================================================================
def panel_frames(prefix, axis, a0, a1, y0, y1, n, wall_pos, proud):
    """ramki boazerii: axis 'x' (tylna ściana) lub 'z' (lewa ściana)"""
    bw = 0.018
    width = (a1 - a0) / n
    for k in range(n):
        p0 = a0 + k * width + 0.07
        p1 = a0 + (k + 1) * width - 0.07
        mid = (p0 + p1) / 2
        span = p1 - p0
        ym = (y0 + y1) / 2
        hh = y1 - y0
        parts = [
            (span, bw, mid, y1),
            (span, bw, mid, y0),
            (bw, hh, p0, ym),
            (bw, hh, p1, ym),
        ]
        for idx, (sa, sh, ca, cy) in enumerate(parts):
            if axis == "x":
                box(f"{prefix}{k}_{idx}", sa, sh, proud, ca, cy, wall_pos, SAGE_DARK, bevel=0.004, seg=2)
            else:
                box(f"{prefix}{k}_{idx}", proud, sh, sa, wall_pos, cy, ca, SAGE_DARK, bevel=0.004, seg=2)


def build_walls():
    bz = -HALF + WALL_T / 2
    h = WALL_H
    # rdzeń ścian (elewacja na zewnątrz)
    box("wall_back_l", WIN["x0"] + HALF, h, WALL_T, (-HALF + WIN["x0"]) / 2, FY + h / 2, bz, FACADE)
    box("wall_back_r", HALF - WIN["x1"], h, WALL_T, (HALF + WIN["x1"]) / 2, FY + h / 2, bz, FACADE)
    box("wall_back_b", WIN["x1"] - WIN["x0"], WIN["y0"] - FY, WALL_T, 0, (FY + WIN["y0"]) / 2, bz, FACADE)
    box("wall_back_t", WIN["x1"] - WIN["x0"], TOP - WIN["y1"], WALL_T, 0, (WIN["y1"] + TOP) / 2, bz, FACADE)
    box("wall_left", WALL_T, h, SIZE, -HALF + WALL_T / 2, FY + h / 2, 0, FACADE)
    # cokół elewacji
    box("facade_plinth_b", SIZE, 0.22, 0.02, 0, FY + 0.11 - 0.05, -HALF - 0.01, M("FacadePlinth", "#A89A86", 0.9))
    box("facade_plinth_l", 0.02, 0.22, SIZE, -HALF - 0.01, FY + 0.11 - 0.05, 0, MATS["FacadePlinth"])

    # farba wewnątrz (cienka warstwa na licu)
    t = 0.006
    pz = IN_BACK + t / 2
    box("paint_back_l", WIN["x0"] - IN_LEFT, h, t, (IN_LEFT + WIN["x0"]) / 2, FY + h / 2, pz, PAINT)
    box("paint_back_r", HALF - WIN["x1"], h, t, (HALF + WIN["x1"]) / 2, FY + h / 2, pz, PAINT)
    box("paint_back_t", 2.0, TOP - WIN["y1"], t, 0, (WIN["y1"] + TOP) / 2, pz, PAINT)
    box("paint_back_b", 2.0, WIN["y0"] - FY, t, 0, (FY + WIN["y0"]) / 2, pz, PAINT)
    box("paint_left", t, h, HALF - IN_BACK, IN_LEFT + t / 2, FY + h / 2, (IN_BACK + HALF) / 2, PAINT)

    # boazeria do wysokości parapetu
    wy0, wy1 = FY, 0.82
    wt = 0.012
    box("wains_back", HALF - IN_LEFT, wy1 - wy0, wt, (IN_LEFT + HALF) / 2, (wy0 + wy1) / 2, IN_BACK + t + wt / 2, SAGE)
    box("wains_left", wt, wy1 - wy0, HALF - IN_BACK, IN_LEFT + t + wt / 2, (wy0 + wy1) / 2, (IN_BACK + HALF) / 2, SAGE)
    fz = IN_BACK + t + wt + 0.004
    fx = IN_LEFT + t + wt + 0.004
    panel_frames("wf_br", "x", 1.0, HALF, 0.3, 0.7, 2, fz, 0.008)
    panel_frames("wf_bm", "x", -1.0, 1.0, 0.3, 0.7, 3, fz, 0.008)
    panel_frames("wf_l", "z", IN_BACK, HALF, 0.3, 0.7, 7, fx, 0.008)
    # listwa przypodłogowa i odbojnica
    box("skirt_back", HALF - IN_LEFT, 0.09, 0.022, (IN_LEFT + HALF) / 2, FY + 0.045, IN_BACK + t + 0.011, CREAM, bevel=0.005)
    box("skirt_left", 0.022, 0.09, HALF - IN_BACK, IN_LEFT + t + 0.011, FY + 0.045, (IN_BACK + HALF) / 2, CREAM, bevel=0.005)
    box("rail_back", HALF - IN_LEFT, 0.035, 0.03, (IN_LEFT + HALF) / 2, wy1, IN_BACK + t + 0.015, CREAM, bevel=0.008)
    box("rail_left", 0.03, 0.035, HALF - IN_BACK, IN_LEFT + t + 0.015, wy1, (IN_BACK + HALF) / 2, CREAM, bevel=0.008)

    # dębowe zwieńczenie ścian (widoczne z góry)
    box("cap_back", SIZE + 0.02, 0.05, WALL_T + 0.03, 0.01, TOP + 0.025, bz, OAK, bevel=0.01)
    box("cap_left", WALL_T + 0.03, 0.05, SIZE + 0.02, -HALF + WALL_T / 2, TOP + 0.025, 0.01, OAK, bevel=0.01)


# =================================================================================
# OKNO – stalowe ramy w stylu loftowym, skrzydła na zawiasach, żaluzja zewnętrzna
# =================================================================================
def build_window():
    x0, x1, y0, y1 = WIN["x0"], WIN["x1"], WIN["y0"], WIN["y1"]
    zc = -HALF + WALL_T / 2
    lin = 0.035
    # ościeżnica
    box("win_lin_t", x1 - x0, lin, WALL_T, 0, y1 - lin / 2, zc, FRAME)
    box("win_lin_b", x1 - x0, lin, WALL_T, 0, y0 + lin / 2, zc, FRAME)
    box("win_lin_l", lin, y1 - y0, WALL_T, x0 + lin / 2, (y0 + y1) / 2, zc, FRAME)
    box("win_lin_r", lin, y1 - y0, WALL_T, x1 - lin / 2, (y0 + y1) / 2, zc, FRAME)
    # parapety
    box("sill_in", x1 - x0 + 0.16, 0.03, 0.14, 0, y0 + 0.0, IN_BACK + 0.06, STONE, bevel=0.006)
    box("sill_out", x1 - x0 + 0.1, 0.03, 0.1, 0, y0 - 0.01, -HALF - 0.04, STONE, bevel=0.006, rx=-0.08)
    # kaseta i prowadnice żaluzji zewnętrznej
    box("blind_box", x1 - x0 + 0.12, 0.11, 0.11, 0, y1 + 0.05, -HALF - 0.055, BLIND, bevel=0.012)
    for sx in (x0 - 0.03, x1 + 0.03):
        box(f"blind_rail_{sx}", 0.03, y1 - y0, 0.04, sx, (y0 + y1) / 2, -HALF - 0.055, BLIND, bevel=0.004)

    # skrzydła
    hz = IN_BACK - 0.025
    yb, yt = y0 + lin + 0.004, y1 - lin - 0.004
    ym = (yb + yt) / 2
    hgt = yt - yb
    for side, hx, sgn in (("L", x0 + lin, 1), ("R", x1 - lin, -1)):
        w = (x1 - x0) / 2 - lin - 0.004
        parts = []
        fw = 0.04

        def X(u):  # u: 0..w od zawiasu
            return hx + sgn * u

        parts.append(box(f"s{side}_l", fw, hgt, 0.045, X(fw / 2), ym, hz, FRAME, bevel=0.004, seg=2))
        parts.append(box(f"s{side}_r", fw, hgt, 0.045, X(w - fw / 2), ym, hz, FRAME, bevel=0.004, seg=2))
        parts.append(box(f"s{side}_t", w, fw, 0.045, X(w / 2), yt - fw / 2, hz, FRAME, bevel=0.004, seg=2))
        parts.append(box(f"s{side}_b", w, fw, 0.045, X(w / 2), yb + fw / 2, hz, FRAME, bevel=0.004, seg=2))
        parts.append(box(f"s{side}_mv", 0.016, hgt - 2 * fw, 0.025, X(w / 2), ym, hz, FRAME))
        for k in (1, 2):
            yy = yb + fw + (hgt - 2 * fw) * k / 3
            parts.append(box(f"s{side}_mh{k}", w - 2 * fw, 0.016, 0.025, X(w / 2), yy, hz, FRAME))
        parts.append(box(f"s{side}_glass", w - 2 * fw + 0.01, hgt - 2 * fw + 0.01, 0.006, X(w / 2), ym, hz, GLASS))
        # klamka
        parts.append(box(f"s{side}_hb", 0.025, 0.05, 0.015, X(w - fw / 2), ym, hz + 0.03, CHROME, bevel=0.004, seg=2))
        parts.append(box(f"s{side}_hh", 0.02, 0.11, 0.018, X(w - fw / 2), ym - 0.045, hz + 0.045, CHROME, bevel=0.006, seg=2))
        # zawiasy
        for yy in (yb + 0.12, yt - 0.12):
            parts.append(cyl(f"s{side}_hinge{yy:.2f}", 0.012, 0.07, hx - sgn * 0.004, yy, hz + 0.02, CHROME, seg=12))
        take(parts)
        o = join(parts, f"Sash_{side}")
        set_origin(o, B(hx, ym, hz))

    # lamele żaluzji (stan na stronie: ile widać od góry)
    for i in range(9):
        y = y1 - 0.07 - i * 0.115
        o = box(f"Blind_{i}", x1 - x0 + 0.04, 0.008, 0.075, 0, y, -HALF - 0.055, BLIND, rx=0.0, static=False)
        add_bevel(o, 0.003, 2)
        o.rotation_euler.x = math.radians(-22)
        bpy.ops.object.select_all(action="DESELECT")
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.convert(target="MESH")


# =================================================================================
# KALORYFER, WENTYLATOR, LAMPY
# =================================================================================
def build_radiator():
    parts = []
    z = IN_BACK + 0.085
    n = 15
    for i in range(n):
        x = -0.7 + i * (1.4 / (n - 1))
        parts.append(box(f"rad_col{i}", 0.07, 0.46, 0.085, x, FY + 0.17 + 0.23, z, RADIATOR, bevel=0.025, seg=3))
    for y in (FY + 0.2, FY + 0.6):
        parts.append(tube(f"rad_hdr{y:.2f}", (-0.74, y, z), (0.74, y, z), 0.022, RADIATOR, seg=14))
    # głowica termostatyczna
    parts.append(cyl("rad_thermo", 0.03, 0.08, 0.8, FY + 0.6, z, RADIATOR, seg=18, rot=(0, math.pi / 2, 0), bevel=0.006))
    take(parts)
    join(parts, "Radiator")
    # rury i wsporniki (statyczne)
    for x in (-0.76, 0.76):
        tube(f"rad_pipe{x}", (x, FY, z), (x, FY + 0.2, z), 0.012, CHROME)
    tube("rad_valve", (0.74, FY + 0.6, z), (0.76, FY + 0.6, z), 0.016, CHROME)
    for x in (-0.5, 0.5):
        box(f"rad_bracket{x}", 0.03, 0.03, 0.07, x, FY + 0.67, IN_BACK + 0.04, STEEL)


def build_fan():
    fx, fz = 0.5, 0.02
    tube("fan_rod", (fx, TOP, fz), (fx, 2.0, fz), 0.012, STEEL)
    cyl("fan_canopy", 0.06, 0.035, fx, TOP, fz, BRASS, seg=24, bevel=0.008)
    cyl("fan_motor", 0.085, 0.09, fx, 1.99, fz, BRASS, seg=28, bevel=0.012)

    rotor = [cyl("fan_hub", 0.06, 0.04, fx, 1.925, fz, BRASS, seg=24, bevel=0.008)]
    for k in range(4):
        a = k * math.pi / 2
        r = 0.27
        cx, cz = fx + math.cos(a) * r, fz - math.sin(a) * r
        b = box(f"fan_blade{k}", 0.4, 0.01, 0.095, cx, 1.925, cz, OAK, bevel=0.004, seg=2, yaw=a)
        b.rotation_euler = Euler((0, 0, a), "XYZ") @ Matrix() if False else b.rotation_euler
        # lekki skręt łopaty
        b.rotation_euler = (Matrix.Rotation(a, 3, "Z") @ Matrix.Rotation(math.radians(10), 3, "X")).to_euler()
        rotor.append(b)
        rotor.append(tube(f"fan_arm{k}", (fx + math.cos(a) * 0.04, 1.925, fz - math.sin(a) * 0.04), (fx + math.cos(a) * 0.1, 1.925, fz - math.sin(a) * 0.1), 0.008, BRASS))
    take(rotor)
    o = join(rotor, "Fan_Rotor")
    set_origin(o, B(fx, 1.925, fz))



# =================================================================================
# TABLICA, ZEGAR, KOROWA TABLICA, MAPA, GIRLANDA, WIESZAKI
# =================================================================================
def build_board():
    zc, zw = 0.2, 2.4
    y0, y1 = 0.95, 2.0
    x = IN_LEFT + 0.006 + 0.012
    box("board", 0.025, y1 - y0, zw, x + 0.0125, (y0 + y1) / 2, zc, BOARD)
    fw = 0.05
    for nm, (w, h, d, cy, cz) in {
        "t": (0.045, fw, zw + fw * 2, y1 + fw / 2, zc),
        "b": (0.045, fw, zw + fw * 2, y0 - fw / 2, zc),
        "l": (0.045, y1 - y0, fw, (y0 + y1) / 2, zc - zw / 2 - fw / 2),
        "r": (0.045, y1 - y0, fw, (y0 + y1) / 2, zc + zw / 2 + fw / 2),
    }.items():
        box(f"board_frame_{nm}", w, h, d, x + 0.0225, cy, cz, OAK, bevel=0.008)
    # półka na kredę
    box("chalk_tray", 0.09, 0.02, zw, x + 0.06, y0 - fw - 0.005, zc, OAK, bevel=0.005)
    box("chalk_lip", 0.012, 0.03, zw, x + 0.1, y0 - fw + 0.005, zc, OAK, bevel=0.004)
    sx = x + 0.06
    ty = y0 - fw + 0.012
    for i, (cz, mm) in enumerate([(-0.6, CHALK), (-0.52, CHALK), (-0.45, CHALK_Y), (0.9, CHALK_P), (0.98, CHALK)]):
        tube(f"chalk{i}", (sx, ty, cz), (sx + rnd.uniform(-0.01, 0.01), ty, cz + 0.07), 0.007, mm, seg=8)
    box("eraser_wood", 0.05, 0.025, 0.14, sx, ty + 0.012, 0.35, OAK_DARK, bevel=0.006, yaw=0.15)
    box("eraser_felt", 0.05, 0.012, 0.14, sx, ty - 0.004, 0.35, FELT, yaw=0.15)

    # rysunki kredą
    fx = x + 0.026
    text_mesh("chalk_hello", "Dzień dobry!", 0.13, CHALK, (fx, 1.83, zc - 0.55), FACE_PX)
    text_mesh("chalk_eq", "a² + b² = c²", 0.1, CHALK_Y, (fx, 1.6, zc - 0.55), FACE_PX)
    text_mesh("chalk_date", "12.12", 0.07, CHALK, (fx, 1.88, zc + 0.95), FACE_PX)
    # trójkąt prostokątny
    ax, ay = zc + 0.35, 1.18
    pts = [(ax, ay), (ax + 0.5, ay), (ax, ay + 0.36)]
    for i in range(3):
        (z1, y1_), (z2, y2_) = pts[i], pts[(i + 1) % 3]
        tube(f"chalk_tri{i}", (fx, y1_, z1), (fx, y2_, z2), 0.006, CHALK, seg=6)
    box("chalk_right_angle_a", 0.004, 0.006, 0.06, fx, ay + 0.06, ax + 0.03, CHALK)
    box("chalk_right_angle_b", 0.004, 0.06, 0.006, fx, ay + 0.03, ax + 0.06, CHALK)
    # słoneczko
    sun_c = (zc + 0.85, 1.45)
    for k in range(16):
        a = k / 16 * 2 * math.pi
        a2 = (k + 1) / 16 * 2 * math.pi
        r = 0.11
        tube(f"chalk_sun{k}", (fx, sun_c[1] + math.sin(a) * r, sun_c[0] + math.cos(a) * r), (fx, sun_c[1] + math.sin(a2) * r, sun_c[0] + math.cos(a2) * r), 0.006, CHALK_Y, seg=6)
    for k in range(8):
        a = k / 8 * 2 * math.pi + 0.2
        tube(f"chalk_ray{k}", (fx, sun_c[1] + math.sin(a) * 0.15, sun_c[0] + math.cos(a) * 0.15), (fx, sun_c[1] + math.sin(a) * 0.22, sun_c[0] + math.cos(a) * 0.22), 0.006, CHALK_Y, seg=6)
    # podkreślenie
    tube("chalk_under", (fx, 1.52, zc - 0.95), (fx, 1.53, zc - 0.2), 0.005, CHALK, seg=6)


def build_wall_decor():
    pz = IN_BACK + 0.006
    # zegar nad korkową tablicą
    cx, cy = 1.6, 1.98
    rot = (math.pi / 2, 0, 0)
    cyl("clock_rim", 0.15, 0.04, cx, cy, pz + 0.02, OAK_DARK, seg=40, rot=rot, bevel=0.008)
    cyl("clock_face", 0.13, 0.042, cx, cy, pz + 0.021, CLOCKFACE, seg=40, rot=rot)
    for k in range(12):
        a = k / 12 * 2 * math.pi
        L = 0.03 if k % 3 == 0 else 0.015
        box(f"clock_tick{k}", 0.006, L, 0.004, cx + math.sin(a) * 0.105, cy + math.cos(a) * 0.105, pz + 0.043, STEEL, rz=-a)
    box("clock_h", 0.01, 0.07, 0.004, cx + math.sin(-0.9) * -0.03, cy + 0.03 * math.cos(0.9), pz + 0.046, STEEL, rz=0.9)
    box("clock_m", 0.007, 0.1, 0.004, cx + 0.045, cy - 0.015, pz + 0.048, STEEL, rz=-1.9)
    cyl("clock_pin", 0.008, 0.01, cx, cy, pz + 0.05, TERRACOTTA, seg=12, rot=rot)

    # tablica korkowa
    x0, x1, y0, y1 = 1.2, 2.02, 1.02, 1.72
    box("cork", x1 - x0, y1 - y0, 0.02, (x0 + x1) / 2, (y0 + y1) / 2, pz + 0.01, CORK)
    for nm, (w, h, cx_, cy_) in {
        "t": (x1 - x0 + 0.06, 0.03, (x0 + x1) / 2, y1 + 0.015),
        "b": (x1 - x0 + 0.06, 0.03, (x0 + x1) / 2, y0 - 0.015),
        "l": (0.03, y1 - y0, x0 - 0.015, (y0 + y1) / 2),
        "r": (0.03, y1 - y0, x1 + 0.015, (y0 + y1) / 2),
    }.items():
        box(f"cork_frame_{nm}", w, h, 0.03, cx_, cy_, pz + 0.015, OAK, bevel=0.006)
    notes = [
        (1.36, 1.55, 0.2, 0.24, PAPER, 0.05),
        (1.62, 1.58, 0.16, 0.16, MUSTARD, -0.08),
        (1.86, 1.5, 0.17, 0.22, PAPER, 0.04),
        (1.4, 1.2, 0.22, 0.16, ROSE, -0.03),
        (1.7, 1.24, 0.24, 0.18, PAPER, 0.06),
        (1.93, 1.18, 0.12, 0.12, LAND2, -0.1),
    ]
    for i, (nx, ny, w, h, mm, r) in enumerate(notes):
        box(f"note{i}", w, h, 0.003, nx, ny, pz + 0.022 + i * 0.0005, mm, rz=r)
        pin = [TERRACOTTA, INK, MUSTARD, TEAL][i % 4]
        sphere(f"pin{i}", 0.011, nx - math.sin(r) * h * 0.4, ny + math.cos(r) * h * 0.4, pz + 0.03, pin, seg=10)
        # linijki tekstu na kartkach
        if mm is PAPER:
            for k in range(4):
                ly = ny + h * 0.25 - k * h * 0.16
                box(f"note{i}_l{k}", w * (0.7 if k < 3 else 0.4), 0.007, 0.001, nx - (0 if k < 3 else w * 0.15), ly, pz + 0.025, M("PaperInk", "#9AA3AE", 1.0), rz=r)

    # girlanda nad oknem
    gx0, gx1, gy = -0.95, 0.95, 2.2
    n = 11
    prev = None
    for k in range(n + 1):
        t = k / n
        x = gx0 + (gx1 - gx0) * t
        y = gy - 0.09 * math.sin(math.pi * t)
        p = (x, y, pz + 0.03)
        if prev:
            tube(f"bunt_str{k}", prev, p, 0.003, M("String", "#8C7B66", 1.0), seg=5)
        prev = p
        if 0 < k < n + 1 and k < n:
            t2 = (k + 0.5) / n
            xm = gx0 + (gx1 - gx0) * t2
            ym = gy - 0.09 * math.sin(math.pi * t2)
            bm = bmesh.new()
            v = [bm.verts.new(B(xm - 0.06, ym, 0) - B(0, 0, 0)), bm.verts.new(B(xm + 0.06, ym, 0)), bm.verts.new(B(xm, ym - 0.12, 0))]
            bm.faces.new(v)
            bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.003)
            obj_from_bm(f"flag{k}", bm, [TERRACOTTA, MUSTARD, SAGE, INK, ROSE][k % 5], B(0, 0, pz + 0.032))

    # mapa świata na lewej ścianie (obok regału)
    lx = IN_LEFT + 0.006
    mz0, mz1, my0, my1 = -1.68, -1.12, 1.18, 1.86
    box("map_paper", 0.008, my1 - my0, mz1 - mz0, lx + 0.004, (my0 + my1) / 2, (mz0 + mz1) / 2, OCEAN)
    box("map_rod_t", 0.016, 0.016, mz1 - mz0 + 0.06, lx + 0.01, my1 + 0.008, (mz0 + mz1) / 2, OAK_DARK, bevel=0.004)
    box("map_rod_b", 0.016, 0.016, mz1 - mz0 + 0.06, lx + 0.01, my0 - 0.008, (mz0 + mz1) / 2, OAK_DARK, bevel=0.004)
    blobs = [(-1.55, 1.68, 0.09, 0.07, LAND), (-1.5, 1.42, 0.05, 0.11, LAND2), (-1.33, 1.66, 0.12, 0.06, LAND2),
             (-1.3, 1.44, 0.06, 0.1, LAND), (-1.2, 1.3, 0.05, 0.04, LAND), (-1.22, 1.62, 0.06, 0.05, LAND)]
    for i, (bz_, by, rz_, ry, mm) in enumerate(blobs):
        sphere(f"map_land{i}", 1.0, lx + 0.009, by, bz_, mm, seg=16, scale=(0.003, ry, rz_))

    # wieszaki z plecakami przy wejściu (lewa ściana, z przodu)
    hz0, hz1, hy = 1.62, 2.15, 1.42
    box("hook_rail", 0.025, 0.08, hz1 - hz0, lx + 0.0125, hy, (hz0 + hz1) / 2, OAK, bevel=0.008)
    for k, hz in enumerate((1.72, 1.88, 2.04)):
        tube(f"hook{k}", (lx + 0.025, hy, hz), (lx + 0.07, hy + 0.02, hz), 0.008, BRASS, seg=8)
        sphere(f"hook_ball{k}", 0.013, lx + 0.072, hy + 0.022, hz, BRASS, seg=10)
    bag(lx + 0.09, hy - 0.2, 1.72, TEAL, yaw=0.0, hang=True)
    bag(lx + 0.09, hy - 0.22, 2.04, MUSTARD, yaw=0.0, hang=True)
    # kurtka na środkowym haczyku
    box("jacket", 0.06, 0.36, 0.2, lx + 0.07, hy - 0.2, 1.88, INK, bevel=0.03, seg=3)
    box("jacket_hood", 0.07, 0.07, 0.14, lx + 0.07, hy - 0.01, 1.88, INK, bevel=0.03, seg=3)


# =================================================================================
# MEBLE
# =================================================================================
def bag(x, y, z, mm, yaw=0.0, hang=False):
    """plecak: zaokrąglony korpus, kieszeń z suwakiem, uchwyt, szelki od strony pleców"""
    n = f"{x:.2f}{z:.2f}"
    c, s_ = math.cos(yaw), -math.sin(yaw)
    box(f"bag_body{n}", 0.11, 0.27, 0.21, x, y, z, mm, bevel=0.05, seg=4, yaw=yaw)
    box(f"bag_pocket{n}", 0.05, 0.12, 0.16, x + c * 0.06, y - 0.045, z + s_ * 0.06, mm, bevel=0.022, seg=3, yaw=yaw)
    box(f"bag_zip{n}", 0.054, 0.008, 0.13, x + c * 0.061, y + 0.012, z + s_ * 0.061, STEEL, yaw=yaw)
    for dz in (-0.055, 0.055):
        px, pz = x - c * 0.06 - s_ * dz * 0 + (-s_) * 0, z
        ox, oz = -s_ * dz, c * dz
        capsule(f"bag_strap{n}{dz}", (x - c * 0.058 + ox, y + 0.1, z - s_ * 0.058 + oz), (x - c * 0.058 + ox, y - 0.1, z - s_ * 0.058 + oz), 0.012, OAK_DARK, seg=8)
    tube(f"bag_handle{n}", (x - 0.0, y + 0.135, z - 0.03), (x, y + 0.135, z + 0.03), 0.008, OAK_DARK, seg=6)


def chair(x, z, mm, name, yaw=0.0):
    """krzesło ucznia; oparcie po stronie +X (uczeń patrzy w -X)"""
    sy = FY + SEAT_H
    for dx in (-0.15, 0.15):
        for dz in (-0.16, 0.16):
            tube(f"{name}_leg{dx}{dz}", (x + dx, FY + 0.01, z + dz), (x + dx * 0.9, sy - 0.02, z + dz * 0.9), 0.011, STEEL, seg=10)
            sphere(f"{name}_foot{dx}{dz}", 0.013, x + dx, FY + 0.008, z + dz, M("Rubber", "#2A2A2A", 0.9), seg=8, scale=(1, 0.6, 1))
    tube(f"{name}_bar_l", (x - 0.14, FY + 0.16, z - 0.15), (x + 0.14, FY + 0.16, z - 0.15), 0.008, STEEL, seg=8)
    tube(f"{name}_bar_r", (x - 0.14, FY + 0.16, z + 0.15), (x + 0.14, FY + 0.16, z + 0.15), 0.008, STEEL, seg=8)
    box(f"{name}_seat", 0.37, 0.022, 0.38, x, sy - 0.011, z, mm, bevel=0.009)
    for dz in (-0.12, 0.12):
        tube(f"{name}_post{dz}", (x + 0.16, sy - 0.01, z + dz), (x + 0.19, sy + 0.2, z + dz), 0.009, STEEL, seg=8)
    box(f"{name}_back", 0.022, 0.17, 0.36, x + 0.195, sy + 0.24, z, mm, bevel=0.009, rz=-0.12)


def desk(x, z, name):
    top = FY + DESK_H
    box(f"{name}_top", 0.5, 0.034, 1.06, x, top - 0.017, z, BIRCH, bevel=0.01)
    box(f"{name}_edge", 0.004, 0.026, 1.0, x - 0.25, top - 0.017, z, OAK, bevel=0.002)
    for sz in (-0.47, 0.47):
        for sx in (-0.19, 0.19):
            tube(f"{name}_leg{sx}{sz}", (x + sx, FY + 0.01, z + sz), (x + sx, top - 0.034, z + sz), 0.014, STEEL, seg=12)
        tube(f"{name}_foot{sz}", (x - 0.22, FY + 0.016, z + sz), (x + 0.22, FY + 0.016, z + sz), 0.014, STEEL, seg=12)
        tube(f"{name}_rail{sz}", (x - 0.2, top - 0.05, z + sz), (x + 0.2, top - 0.05, z + sz), 0.01, STEEL, seg=10)
    # metalowa półka pod blatem i panel od strony tablicy
    box(f"{name}_shelf", 0.36, 0.008, 0.9, x - 0.02, top - 0.14, z, STEEL)
    box(f"{name}_modesty", 0.008, 0.2, 0.9, x - 0.2, top - 0.15, z, M("PerfSteel", "#4A4F55", 0.5, 0.5))


def desk_items(x, z, k):
    top = FY + DESK_H
    kind = k % 6
    if kind in (0, 3):
        # otwarty zeszyt + ołówek
        box(f"nb{k}_l", 0.16, 0.006, 0.11, x - 0.05, top + 0.003, z - 0.25 - 0.058, PAPER, yaw=0.1 * (1 if k % 2 else -1), rz=0.02)
        box(f"nb{k}_r", 0.16, 0.006, 0.11, x - 0.05, top + 0.003, z - 0.25 + 0.058, PAPER, yaw=0.1 * (1 if k % 2 else -1), rz=-0.02)
        box(f"nb{k}_c", 0.165, 0.004, 0.23, x - 0.05, top + 0.0005, z - 0.25, BOOK_MATS[k % len(BOOK_MATS)], yaw=0.1 * (1 if k % 2 else -1))
        tube(f"pencil{k}", (x - 0.12, top + 0.008, z - 0.1), (x + 0.02, top + 0.008, z - 0.03), 0.005, MUSTARD, seg=6)
    if kind in (1, 4, 5):
        for i in range(2 + k % 2):
            box(f"bk{k}_{i}", 0.17, 0.025, 0.12, x - 0.06, top + 0.0125 + i * 0.026, z + 0.27, BOOK_MATS[(k + i * 3) % len(BOOK_MATS)], bevel=0.004, seg=2, yaw=rnd.uniform(-0.2, 0.2))
    if kind in (2, 4):
        cyl(f"bottle{k}", 0.028, 0.17, x + 0.12, top + 0.085, z + 0.42, TEAL if k % 2 else TERRACOTTA, seg=18, bevel=0.01)
        cyl(f"bottle_cap{k}", 0.02, 0.03, x + 0.12, top + 0.185, z + 0.42, STEEL, seg=14)
    if kind in (0, 2, 5):
        box(f"pcase{k}", 0.06, 0.04, 0.2, x + 0.05, top + 0.02, z + (0.2 if kind != 2 else -0.3), ROSE if k % 2 else INK, bevel=0.018, seg=3, yaw=0.3)
    if kind == 3:
        sphere(f"apple{k}", 0.035, x + 0.1, top + 0.033, z + 0.35, RED, seg=14, scale=(1, 0.9, 1))
        tube(f"apple_stem{k}", (x + 0.1, top + 0.06, z + 0.35), (x + 0.105, top + 0.08, z + 0.35), 0.003, OAK_DARK, seg=5)


def teacher_corner():
    x, z = -1.47, 1.1
    top = FY + 0.76
    box("tdesk_top", 0.6, 0.04, 1.22, x, top - 0.02, z, OAK, bevel=0.012)
    # kontener z szufladami po stronie okna
    box("tdesk_ped", 0.52, top - 0.04 - FY, 0.4, x, FY + (top - 0.04 - FY) / 2, z - 0.38, CREAM, bevel=0.01)
    for k in range(3):
        yy = FY + 0.1 + k * 0.2
        box(f"tdesk_drw{k}", 0.006, 0.17, 0.36, x - 0.262, yy + 0.06, z - 0.38, CREAM, bevel=0.004)
        box(f"tdesk_knob{k}", 0.02, 0.012, 0.1, x - 0.272, yy + 0.12, z - 0.38, BRASS, bevel=0.004)
    # panel czołowy od strony uczniów
    box("tdesk_front", 0.02, top - 0.04 - FY - 0.12, 1.16, x + 0.28, FY + 0.12 + (top - 0.04 - FY - 0.12) / 2, z, SAGE_DARK, bevel=0.006)
    tube("tdesk_leg", (x, FY, z + 0.56), (x, top - 0.04, z + 0.56), 0.016, OAK_DARK)
    box("tdesk_leg_panel", 0.5, top - 0.04 - FY, 0.03, x, FY + (top - 0.04 - FY) / 2, z + 0.58, OAK, bevel=0.008)

    # laptop (ekran do nauczyciela)
    box("laptop_base", 0.22, 0.012, 0.3, x - 0.05, top + 0.006, z + 0.05, CHROME, bevel=0.004, seg=2)
    box("laptop_lid", 0.012, 0.2, 0.3, x + 0.065, top + 0.1, z + 0.05, CHROME, bevel=0.004, seg=2, rz=0.28)
    box("laptop_screen", 0.002, 0.17, 0.27, x + 0.056, top + 0.1, z + 0.05, SCREEN, rz=0.28)
    # globus
    gx, gz = x + 0.12, z - 0.42
    cyl("globe_base", 0.06, 0.02, gx, top + 0.01, gz, OAK_DARK, seg=24, bevel=0.005)
    tube("globe_stem", (gx, top + 0.02, gz), (gx, top + 0.08, gz), 0.007, BRASS)
    sphere("globe", 0.1, gx, top + 0.18, gz, OCEAN, seg=28, rot=(0.4, 0, 0))
    for i, (a, b, s) in enumerate([(0.3, 0.6, 0.05), (2.1, 0.2, 0.06), (3.6, -0.3, 0.045), (4.7, 0.5, 0.035), (1.1, -0.7, 0.04)]):
        px = gx + math.cos(a) * math.cos(b) * 0.098
        pz_ = gz + math.sin(a) * math.cos(b) * 0.098
        py = top + 0.18 + math.sin(b) * 0.098
        o = sphere(f"globe_land{i}", s, px, py, pz_, LAND2, seg=12, scale=(1, 0.8, 1))
        o.scale = (0.9, 0.9, 0.9)
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, cap_ends=False, segments=32, radius=0.12)
    bm2 = bm
    # pół-pierścień merydianu
    me_ring = []
    for k in range(17):
        a = -math.pi / 2 + k / 16 * math.pi
        me_ring.append((gx - math.cos(a) * 0.12 * 0.0, top + 0.18 + math.sin(a) * 0.12, gz - math.cos(a) * 0.12))
    bm.free()
    for k in range(16):
        tube(f"globe_mer{k}", me_ring[k], me_ring[k + 1], 0.005, BRASS, seg=6)
    # stos książek i kubek z ołówkami
    for i in range(3):
        box(f"tbook{i}", 0.2, 0.035, 0.15, x - 0.1, top + 0.0175 + i * 0.036, z + 0.45, [INK, TERRACOTTA, CREAM][i], bevel=0.005, seg=2, yaw=0.12 * (i - 1))
    cyl("mug", 0.035, 0.08, x - 0.15, top + 0.04, z - 0.15, CERAMIC, seg=20, bevel=0.006)
    for i, mm in enumerate((TERRACOTTA, INK, MUSTARD)):
        tube(f"tpen{i}", (x - 0.15 + (i - 1) * 0.01, top + 0.04, z - 0.15 + (i % 2) * 0.01), (x - 0.15 + (i - 1) * 0.025, top + 0.15, z - 0.15 + (i - 1) * 0.015), 0.004, mm, seg=6)
    # fotel nauczyciela (przodem do uczniów, +X)
    cx, cz = -1.92, 1.25
    cyl("tchair_base", 0.02, 0.012, cx, FY + 0.03, cz, STEEL)
    for k in range(5):
        a = k / 5 * 2 * math.pi
        tube(f"tchair_spoke{k}", (cx, FY + 0.04, cz), (cx + math.cos(a) * 0.22, FY + 0.03, cz + math.sin(a) * 0.22), 0.012, STEEL, seg=8)
        sphere(f"tchair_wheel{k}", 0.022, cx + math.cos(a) * 0.22, FY + 0.022, cz + math.sin(a) * 0.22, STEEL, seg=10)
    tube("tchair_gas", (cx, FY + 0.04, cz), (cx, FY + 0.42, cz), 0.018, CHROME)
    box("tchair_seat", 0.44, 0.07, 0.44, cx + 0.02, FY + 0.46, cz, INK, bevel=0.03)
    box("tchair_back", 0.06, 0.42, 0.42, cx - 0.17, FY + 0.72, cz, INK, bevel=0.03, rz=0.12)
    # kosz na śmieci
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=False, segments=24, radius1=0.09, radius2=0.11, depth=0.26)
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.006)
    obj_from_bm("bin", bm, SAGE_DARK, B(-1.88, FY + 0.13, 0.25), smooth=60)
    cyl("bin_bottom", 0.09, 0.006, -1.88, FY + 0.003, 0.25, SAGE_DARK, seg=24)
    sphere("paper_ball", 0.035, -1.86, FY + 0.22, 0.23, PAPER, seg=8)


def bookshelf():
    x0, x1 = IN_LEFT + 0.03, -1.15
    z0, z1 = IN_BACK + 0.012, IN_BACK + 0.33
    y0, y1 = FY, 1.55
    th = 0.025
    xc, zc, w, d = (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0
    box("shelf_side_l", th, y1 - y0, d, x0 + th / 2, (y0 + y1) / 2, zc, OAK, bevel=0.005)
    box("shelf_side_r", th, y1 - y0, d, x1 - th / 2, (y0 + y1) / 2, zc, OAK, bevel=0.005)
    box("shelf_top", w + 0.02, th, d + 0.01, xc, y1 - th / 2, zc + 0.005, OAK, bevel=0.006)
    box("shelf_back", w, y1 - y0, 0.01, xc, (y0 + y1) / 2, z0 + 0.005, SAGE_DARK)
    box("shelf_plinth", w, 0.07, 0.015, xc, FY + 0.035, z1 - 0.02, OAK_DARK)
    levels = [FY + 0.07, 0.44, 0.8, 1.16]
    for i, ly in enumerate(levels):
        box(f"shelf_board{i}", w - 2 * th, th, d - 0.012, xc, ly + th / 2, zc + 0.006, OAK, bevel=0.004)
    # książki
    for li, ly in enumerate(levels[1:] + [None]):
        if ly is None:
            break
    for li, ly in enumerate(levels):
        base = ly + th
        cap = (levels[li + 1] if li + 1 < len(levels) else y1 - th) - base - 0.02
        if li == 0:
            # kosze na dole
            for k, (bx, mm) in enumerate([(x0 + 0.2, M("Basket", "#CDB48A", 0.95)), (x1 - 0.2, MATS["Basket"])]):
                box(f"basket{k}", 0.3, 0.24, d - 0.05, bx, base + 0.12, zc + 0.01, mm, bevel=0.015)
                box(f"basket_rim{k}", 0.31, 0.025, d - 0.04, bx, base + 0.235, zc + 0.01, OAK_DARK, bevel=0.008)
            continue
        cx = x0 + th + 0.01
        end = x1 - th - 0.01
        k = 0
        while cx < end - 0.03:
            if li == 2 and k == 7:
                # mała roślinka w środku półki
                cyl("shelf_pot", 0.045, 0.08, cx + 0.06, base + 0.04, zc + 0.02, CERAMIC, seg=18, r2=0.05, bevel=0.005)
                succulent(cx + 0.06, base + 0.08, zc + 0.02, 0.6)
                cx += 0.14
                k += 1
                continue
            if li == 3 and k == 5:
                # leżący stos
                for s in range(4):
                    box(f"stack{li}_{s}", 0.17, 0.03, 0.2, cx + 0.09, base + 0.015 + s * 0.031, zc + 0.03, BOOK_MATS[(s * 2 + li) % len(BOOK_MATS)], bevel=0.004, seg=2, yaw=rnd.uniform(-0.15, 0.15))
                cx += 0.2
                k += 1
                continue
            bw = rnd.uniform(0.022, 0.045)
            bh = min(cap, rnd.uniform(0.17, 0.26))
            bd = rnd.uniform(0.17, 0.23)
            mm = rnd.choice(BOOK_MATS)
            lean = 0.0
            if rnd.random() < 0.08 and cx + 0.08 < end:
                lean = 0.25
            box(f"book{li}_{k}", bw, bh, bd, cx + bw / 2 + (math.sin(lean) * bh / 2), base + bh / 2 * math.cos(lean), zc + 0.03 - (0.23 - bd) / 2, mm, bevel=0.003, seg=1, rz=-lean)
            # pasek na grzbiecie
            if rnd.random() < 0.45:
                box(f"book{li}_{k}_band", bw + 0.002, 0.012, 0.004, cx + bw / 2 + (math.sin(lean) * bh / 2), base + bh * 0.72, zc + 0.03 + bd / 2 - (0.23 - bd) / 2, BRASS if rnd.random() < 0.5 else CREAM, rz=-lean)
            cx += bw + (math.sin(lean) * bh if lean else 0.002)
            k += 1
            if rnd.random() < 0.06:
                cx += 0.05
    # na górze: zwisająca roślina i pudełko
    pot_x, pot_z = x0 + 0.2, zc + 0.02
    cyl("top_pot", 0.07, 0.11, pot_x, y1 + 0.055, pot_z, TERRACOTTA, seg=22, r2=0.08, bevel=0.008)
    cyl("top_soil", 0.072, 0.01, pot_x, y1 + 0.105, pot_z, SOIL, seg=22)
    trailing_plant(pot_x, y1 + 0.11, pot_z)
    box("top_box", 0.26, 0.12, 0.22, x1 - 0.2, y1 + 0.06, zc + 0.02, MUSTARD, bevel=0.01)
    box("top_box_lid", 0.27, 0.03, 0.23, x1 - 0.2, y1 + 0.13, zc + 0.02, MUSTARD, bevel=0.01)


# =================================================================================
# ROŚLINY
# =================================================================================
def succulent(x, y, z, s=1.0):
    for k in range(9):
        a = k * 2.39996
        r = 0.012 + 0.004 * k
        tilt = 0.35 + k * 0.08
        cyl(f"succ{x:.2f}{k}", 0.012 * s, 0.05 * s, x + math.cos(a) * r * s, y + 0.02 * s, z + math.sin(a) * r * s, LEAF2 if k % 2 else LEAF, seg=8, r2=0.002,
            rot=(math.sin(a) * tilt, -math.cos(a) * tilt, 0))


def monstera(x, z, s=1.0):
    pot_h = 0.32 * s
    cyl("mon_pot", 0.16 * s, pot_h, x, FY + pot_h / 2, z, CERAMIC, seg=32, r2=0.19 * s, bevel=0.012)
    cyl("mon_pot_band", 0.172 * s, 0.05 * s, x, FY + 0.04 * s, z, TERRACOTTA, seg=32, r2=0.168 * s)
    cyl("mon_soil", 0.18 * s, 0.01, x, FY + pot_h - 0.015, z, SOIL, seg=28)
    rng = random.Random(5)
    n = 11
    for k in range(n):
        a = k * 2.39996 + 0.3
        stem_h = (0.45 + 0.5 * rng.random()) * s
        lean = 0.25 + 0.35 * rng.random()
        top = (x + math.cos(a) * lean * stem_h * 0.6, FY + pot_h + stem_h, z + math.sin(a) * lean * stem_h * 0.6)
        tube(f"mon_stem{k}", (x + math.cos(a) * 0.02, FY + pot_h - 0.01, z + math.sin(a) * 0.02), top, 0.008 * s, LEAF3, seg=6)
        L = (0.28 + 0.14 * rng.random()) * s
        yaw = -a  # three->blender: kierunek (cos a, -sin a) w XY Blendera
        pitch = -0.5 + 0.7 * rng.random()
        leaf(f"mon_leaf{k}", *top, L, L * 0.85, yaw, pitch, [LEAF, LEAF2, LEAF3][k % 3], curl=0.3)


def trailing_plant(x, y, z):
    rng = random.Random(9)
    vines = [(1, 0.0), (1, 0.35), (-1, 0.1)]
    for vi, (side, off) in enumerate(vines):
        px, py, pz = x, y, z
        for k in range(9):
            if k < 2:
                px += 0.05 * side
                pz += 0.04 + off * 0.05
                py += 0.01
            else:
                py -= 0.08
                px += 0.005 * side
                pz += rng.uniform(-0.01, 0.02)
            if vi == 2 and k > 3:
                break
            yaw = rng.uniform(0, 2 * math.pi)
            leaf(f"vine{vi}_{k}", px, py, pz, 0.06, 0.05, yaw, rng.uniform(-0.6, 0.3), LEAF2 if k % 2 else LEAF, curl=0.15)
        tube(f"vine_str{vi}", (x, y, z), (px, py, pz), 0.002, LEAF3, seg=4)


def window_pot_plants():
    # roślina w doniczce na zewnętrznym parapecie? – nie; dwie małe przy kaloryferze
    pass


# =================================================================================
# UCZEŃ – wzór (biodra w 0,0,0, patrzy w -X, siedzi)
# =================================================================================
def build_student():
    """Trzy węzły, żeby postawa (pochylenie) nie wbijała nóg w podłogę ani dłoni w ławkę:
    Student        – nogi, ręce oparte na ławce (nie ruszają się)
    └ Student_Torso – tułów i szyja, obrót wokół bioder (0,0,0)
      └ Student_Head – głowa i włosy, obrót wokół nasady szyi
    """
    parts = []  # Student
    torso = []  # Student_Torso
    headp = []  # Student_Head
    # tułów (bluza)
    torso.append(box("st_torso", 0.15, 0.3, 0.25, 0.01, 0.17, 0, SHIRT, bevel=0.06, seg=4, rz=0.06))
    # ramiona
    for sz in (-1, 1):
        sh = (0.005, 0.285, sz * 0.13)
        el = (-0.1, 0.25, sz * 0.155)
        hand = (-0.3, 0.3, sz * 0.075)
        parts.append(capsule(f"st_uarm{sz}", sh, el, 0.038, SHIRT))
        parts.append(capsule(f"st_farm{sz}", el, (hand[0] + 0.035, hand[1] - 0.005, hand[2]), 0.032, SHIRT))
        parts.append(sphere(f"st_hand{sz}", 0.032, *hand, SKIN, seg=12, scale=(1.2, 0.7, 1)))
        # nogi
        hip = (0.0, 0.03, sz * 0.065)
        knee = (-0.3, 0.04, sz * 0.07)
        foot = (-0.33, -0.35, sz * 0.075)
        parts.append(capsule(f"st_thigh{sz}", hip, knee, 0.052, PANTS))
        parts.append(capsule(f"st_shin{sz}", knee, foot, 0.042, PANTS))
        parts.append(box(f"st_shoe{sz}", 0.14, 0.05, 0.075, foot[0] - 0.03, -0.372, foot[2], SHOE, bevel=0.022, seg=3))
    # szyja, głowa, włosy
    torso.append(tube("st_neck", (0.01, 0.3, 0), (0.0, 0.37, 0), 0.035, SKIN))
    head = (-0.005, 0.45, 0)
    headp.append(sphere("st_head", 0.1, *head, SKIN, seg=22, scale=(1, 1.05, 0.95)))
    for sz in (-1, 1):
        headp.append(sphere(f"st_ear{sz}", 0.022, 0.0, 0.445, sz * 0.095, SKIN, seg=10, scale=(1, 1.2, 0.6)))
    # czupryna: kopuła przesunięta do tyłu i lekko w górę
    hair = sphere("st_hair", 0.106, head[0] + 0.012, head[1] + 0.022, 0, HAIR, seg=22, scale=(1.02, 1.0, 0.98))
    # obetnij dolną-przednią część czupryny (twarz)
    bm = bmesh.new()
    bm.from_mesh(hair.data)
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    # płaszczyzna w lokalnym układzie Blendera (obiekt nie ma obrotu): normal skierowany w dół-przód
    n = Vector((-0.75, 0.0, -0.66)).normalized()  # przód = -X, dół = -Z w Blenderze
    bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-6, plane_co=(-0.01, 0, -0.005), plane_no=n, clear_outer=True)
    bmesh.ops.contextual_create(bm, geom=[e for e in bm.edges if e.is_boundary])
    autosmooth(bm, 50)
    bm.to_mesh(hair.data)
    bm.free()
    headp.append(hair)
    # oczy (patrzą na tablicę)
    for sz in (-1, 1):
        headp.append(sphere(f"st_eye{sz}", 0.012, head[0] - 0.093, head[1] + 0.005, sz * 0.035, M("Eye", "#2B2520", 0.3), seg=8))

    def node(objs, name, pivot3):
        take(objs)
        o = join(objs, name)
        # obrót pierwszej części nie może przejść na węzeł – wypiekamy go w siatkę
        o.data.transform(o.matrix_basis.to_3x3().to_4x4())
        o.rotation_euler = (0, 0, 0)
        o.scale = (1, 1, 1)
        set_origin(o, B(*pivot3))
        return o

    root = node(parts, "Student", (0, 0, 0))
    body = node(torso, "Student_Torso", (0, 0, 0))
    skull = node(headp, "Student_Head", (0, 0.34, 0))
    body.parent = root
    body.matrix_parent_inverse = Matrix()
    skull.parent = body
    skull.matrix_parent_inverse = Matrix()
    skull.location = B(0, 0.34, 0)
    return root


# =================================================================================
# SKŁADANIE
# =================================================================================
build_floor()
build_walls()
build_window()
build_radiator()
build_fan()
build_board()
build_wall_decor()

k = 0
for dx in DESK_X:
    for dz in DESK_Z:
        desk(dx, dz, f"desk{k}")
        desk_items(dx, dz, k)
        for j, sdz in enumerate((-SEAT_DZ, SEAT_DZ)):
            chair(dx + CHAIR_DX, dz + sdz, CHAIR_MATS[(k * 2 + j) % len(CHAIR_MATS)], f"chair{k}_{j}")
        k += 1
# plecaki przy krzesłach
bag(0.12, FY + 0.13, -0.42, TERRACOTTA, yaw=0.4)
bag(1.05, FY + 0.13, 1.2, INK, yaw=-0.3)
bag(1.98, FY + 0.13, 0.15, SAGE, yaw=1.2)

teacher_corner()
bookshelf()
monstera(1.82, -1.72, 1.0)
student = build_student()
# wzór siedzi na wolnym krześle (strona i tak ustawia każdą kopię na jej miejscu)
student.location = B(DESK_X[1] + CHAIR_DX, FY + SEAT_H, DESK_Z[0] - SEAT_DZ)

# scal statykę po materiałach w jeden obiekt
static = join(list(STATIC), "Classroom_Static")

# ---------- podgląd (nie eksportowany) --------------------------------------------
def copy_tree(o, parent=None):
    c = o.copy()
    PREVIEW.objects.link(c)
    if parent:
        c.parent = parent
        c.matrix_parent_inverse = Matrix()
    for ch in o.children:
        copy_tree(ch, c)
    return c


def preview_setup():
    sc = bpy.context.scene
    tgt = bpy.data.objects.new("PreviewTarget", None)
    PREVIEW.objects.link(tgt)
    tgt.location = B(0, 0.8, 0)
    cam_d = bpy.data.cameras.new("PreviewCam")
    cam_d.lens = 55
    cam = bpy.data.objects.new("PreviewCam", cam_d)
    PREVIEW.objects.link(cam)
    cam.location = B(6.2, 7.6, 9.0)
    c = cam.constraints.new("TRACK_TO")
    c.target = tgt
    c.track_axis = "TRACK_NEGATIVE_Z"
    c.up_axis = "UP_Y"
    sc.camera = cam
    sun_d = bpy.data.lights.new("PreviewSun", "SUN")
    sun_d.energy = 4.0
    sun_d.angle = math.radians(4)
    sun_d.color = (1.0, 0.95, 0.86)
    sun = bpy.data.objects.new("PreviewSun", sun_d)
    PREVIEW.objects.link(sun)
    sun.location = B(10, 18, 9)
    c2 = sun.constraints.new("TRACK_TO")
    c2.target = tgt
    c2.track_axis = "TRACK_NEGATIVE_Z"
    c2.up_axis = "UP_Y"
    w = sc.world or bpy.data.worlds.new("World")
    sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = srgb("#F3E9D6")
    bg.inputs[1].default_value = 0.9
    sc.render.resolution_x = 1400
    sc.render.resolution_y = 1000
    sc.render.film_transparent = False
    try:
        sc.view_settings.view_transform = "AgX"
    except Exception:
        pass
    # uczniowie do podglądu (kopie wzoru)
    for i, (dx, dz) in enumerate([(DESK_X[0], DESK_Z[0]), (DESK_X[1], DESK_Z[1]), (DESK_X[2], DESK_Z[0]), (DESK_X[0], DESK_Z[1])]):
        for j, sdz in enumerate((-SEAT_DZ, SEAT_DZ)):
            if (i + j) % 3 == 2:
                continue
            s = copy_tree(student)
            s.location = B(dx + CHAIR_DX, FY + SEAT_H, dz + sdz)
            # podgląd postaw: co drugi garbi się nad ławką, co trzeci odchyla
            lean = [(0.16, 0.35), (-0.14, -0.12), (0, 0)][(i * 2 + j) % 3]
            s.children[0].rotation_euler.y = -lean[0]
            s.children[0].children[0].rotation_euler.y = -lean[1]


preview_setup()

# ---------- eksport ---------------------------------------------------------------
if EXPORT:
    bpy.ops.object.select_all(action="DESELECT")
    for o in COL.objects:
        o.select_set(True)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_cameras=False,
        export_lights=False,
        export_texcoords=False,
        export_meshopt_compression_enable=True,
    )

result = {
    "objects": [o.name for o in COL.objects],
    "static_tris": sum(len(p.vertices) - 2 for p in static.data.polygons),
    "materials": len(static.data.materials),
    "out": OUT if EXPORT else None,
}
