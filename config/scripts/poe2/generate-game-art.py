#!/usr/bin/env python3
"""Turns the drawings of the passive tree and of the Atlas into small WebP sheets with one index.

Usage (needs Pillow 11.3 or newer, and node for the zstd files):
  git clone --depth 1 --branch v0.28.0 --filter=blob:none --no-checkout \
    https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2 <folder>
  git -C <folder> checkout v0.28.0 -- src/TreeData/1_0
  git clone --depth 1 --filter=blob:none --no-checkout https://github.com/repoe-fork/poe2 <repoe>
  git -C <repoe> checkout 3e883fe521578ea6edbbcfc55c6848b354966724 -- data/Art/2DItems/QuestItems \
    data/Art/2DItems/Currency/PrecursorTablets data/passive_skill_trees/Atlas.json version.txt
  git clone --filter=blob:none --no-checkout https://github.com/natedunn/exile.sh <atlas>
  git -C <atlas> checkout b6cf52d181f9286f3e7cbbd184fca37a7fa1eac7 -- public/data-releases/atlas-1-0-r1
  curl -o <atlas>/MapDuplication.webp \
    https://cdn.poe2db.tw/image/Art/2DArt/SkillIcons/passives/AtlasTrees/MapDuplication.webp
  python3 -I config/scripts/poe2/generate-game-art.py <folder>/src/TreeData/1_0 <repoe> <atlas>

The sheets move their icons from one version to the next, so this refuses a folder whose tree.lua is
not the one in resources/pob-engine: the icons would land on the wrong points. The Atlas goes by the
number of each point and the full path of its drawing, never by a name that looks alike.
"""
import hashlib
import io
import json
import math
import struct
import subprocess
import sys
from collections import defaultdict
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / 'src/renderer/src/poe2/assets/game-art'
ENGINE_TREE = ROOT / 'resources/pob-engine/pob/src/TreeData/1_0/tree.lua'
OUR_TREE = ROOT / 'resources/poe2-trees/1_0.json'
MOST_BYTES = 25 * 1024 * 1024
UNZIP = 'process.stdout.write(require("zlib").zstdDecompressSync(require("fs").readFileSync(process.argv[1])))'
BLOCK_BYTES = {71: 8, 72: 8, 98: 16, 99: 16}
STRAIGHT = (0, 2147483647)
ATLAS = ROOT / 'resources/poe2-atlas/en.json'
BOOKS = 'QuestItems/Skillbooks'
# The game's own item for the points of each Atlas tree. It has no book for Incursion: that is its tablet.
EMBLEMS = {'atlas': 'QuestItems/AtlasSkillBook', 'abyss': f'{BOOKS}/AbyssAtlasSkillBook',
           'breach': f'{BOOKS}/BreachAtlasSkillBook', 'delirium': f'{BOOKS}/DeliriumAtlasSkillBook',
           'expedition': f'{BOOKS}/ExpeditionAtlasSkillBook', 'ritual': f'{BOOKS}/RitualAtlasSkillBook',
           'incursion': 'Currency/PrecursorTablets/PrecursorTabletIncursion'}
ATLAS_ART = 'public/data-releases/atlas-1-0-r1'
# The one drawing that is not in that folder: its file and what must be in it.
ATLAS_ALONE = {'art/2dart/skillicons/passives/atlastrees/mapduplication.dds':
               ('MapDuplication.webp', '02cc6bc7d63c40a319e777bbb24d04ab4a87564d4130fb339a4cd70508887adc')}
OLD_PREFIXES = ('art/2dart/skillicons/', 'art/textures/interface/2d/2dart/uiimages/ingame/',
                'art/2dart/uiimages/ingame/passivemastery/masterybackgroundgraphic/')


def art_key(name):
    """The same as `artKey` in src/renderer/src/poe2/art/game-art/game-art.ts."""
    key = name.lower().removesuffix('.dds')
    for prefix in OLD_PREFIXES:
        key = key.removeprefix(prefix)
    return key


class Sheet:
    """A DDS texture array: one drawing in each layer."""

    def __init__(self, path):
        done = subprocess.run(['node', '-e', UNZIP, str(path)], stdout=subprocess.PIPE, check=True)
        self.raw = done.stdout
        self.height, self.width = struct.unpack_from('<II', self.raw, 12)
        mips = struct.unpack_from('<I', self.raw, 28)[0]
        self.format, _, _, self.layers, _ = struct.unpack_from('<IIIII', self.raw, 128)
        self.first = self.bytes_of(self.width, self.height)
        self.stride = sum(
            self.bytes_of(max(1, self.width >> mip), max(1, self.height >> mip)) for mip in range(mips)
        )
        if 148 + self.stride * self.layers != len(self.raw):
            sys.exit(f'{path.name} does not have the size its header says')

    def bytes_of(self, width, height):
        if self.format in BLOCK_BYTES:
            return ((width + 3) // 4) * ((height + 3) // 4) * BLOCK_BYTES[self.format]
        return width * height * 4

    def layer(self, number):
        """Lua counts from 1."""
        start = 148 + (number - 1) * self.stride
        header = bytearray(self.raw[:148])
        struct.pack_into('<I', header, 28, 1)
        struct.pack_into('<I', header, 140, 1)
        image = Image.open(io.BytesIO(bytes(header) + self.raw[start : start + self.first]))
        return image.convert('RGBA')


class Art:
    def __init__(self, source, coords):
        self.source = source
        self.coords = coords
        self.sheets = {}
        self.index = {'files': [], 'art': {}}

    def take(self, name, sheet_name):
        """One drawing, cut to its own size: the sheet pads each to a multiple of four."""
        sheet = self.sheets.get(sheet_name) or Sheet(self.source / sheet_name)
        self.sheets[sheet_name] = sheet
        place = self.coords[sheet_name][name]
        if isinstance(place, int):
            return sheet.layer(place), place
        left, top, right, bottom, layer = place
        return sheet.layer(layer).crop((left, top, right, bottom)), layer

    def save(self, file, image, **how):
        self.index['files'].append(file)
        image.save(OUT / file, 'WEBP', method=4, **how)

    def pack(self, file, wanted, cell, **how):
        """Many drawings in one file. Two names of the same drawing share its place."""
        places = {}
        images = []
        for name, sheet_name in wanted:
            place = self.coords[sheet_name][name]
            once = (sheet_name, place if isinstance(place, int) else tuple(place))
            if once not in places:
                places[once] = len(images)
                images.append(self.take(name, sheet_name)[0].resize(cell, Image.LANCZOS))
        columns = math.ceil(math.sqrt(len(images)))
        rows = math.ceil(len(images) / columns)
        whole = Image.new('RGBA', (columns * cell[0], rows * cell[1]))
        for number, image in enumerate(images):
            whole.paste(image, ((number % columns) * cell[0], (number // columns) * cell[1]))
        at = len(self.index['files'])
        for name, sheet_name in wanted:
            place = self.coords[sheet_name][name]
            number = places[(sheet_name, place if isinstance(place, int) else tuple(place))]
            self.index['art'][art_key(name)] = [
                at, (number % columns) * cell[0], (number // columns) * cell[1], *cell
            ]
        self.save(file, whole, **how)

    def pack_pictures(self, file, pictures, cell, **how):
        """The same for drawings that come one to a file."""
        columns = math.ceil(math.sqrt(len(pictures)))
        whole = Image.new('RGBA', (columns * cell, math.ceil(len(pictures) / columns) * cell))
        for number, (key, picture) in enumerate(pictures):
            x, y = (number % columns) * cell, (number // columns) * cell
            whole.paste(picture.resize((cell, cell), Image.LANCZOS), (x, y))
            self.index['art'][key] = [len(self.index['files']), x, y, cell, cell]
        self.save(file, whole, **how)

    def alone(self, file, name, sheet_name, size, **how):
        image = self.take(name, sheet_name)[0].resize(size, Image.LANCZOS)
        self.index['art'][art_key(name)] = [len(self.index['files']), 0, 0, *size]
        self.save(file, image, **how)


def bend_between(node, other, orbit, radii, places, tree):
    """The signed radius of a curved line, as PassiveTree.lua works it out; null when it is straight."""
    (ax, ay), (bx, by) = places[node], places[other]
    one, two = tree['nodes'][node], tree['nodes'][other]
    if orbit not in STRAIGHT and abs(orbit) < len(radii):
        radius = radii[abs(orbit)]
        return math.copysign(radius, orbit) if 0 < math.hypot(bx - ax, by - ay) < radius * 2 else None
    if orbit == 0 and one['group'] == two['group'] and one['orbit'] == two['orbit'] != 0:
        middle = tree['groups'][one['group'] - 1]
        side = (bx - ax) * (middle['y'] - ay) - (by - ay) * (middle['x'] - ax)
        return radii[one['orbit']] * (1 if side < 0 else -1)
    return None


def layout_of(tree):
    """What our own tree file does not say: icons, curves, and the drawings behind the points."""
    ours = json.loads(OUR_TREE.read_text('utf8'))['nodes']
    radii = tree['constants']['orbitRadii']
    angles = tree['constants']['orbitAnglesByOrbit']
    places = {}
    for key, node in tree['nodes'].items():
        group = tree['groups'][node['group'] - 1]
        angle = angles[node['orbit']][node['orbitIndex']]
        radius = radii[node['orbit']]
        places[key] = (group['x'] + math.sin(angle) * radius, group['y'] - math.cos(angle) * radius)
    nodes, bends, patterns, locks = {}, [], [], {}
    linked_from = defaultdict(list)
    for node in tree['nodes'].values():
        for link in node['connections']:
            linked_from[link['id']].append(node['skill'])
    for key, node in tree['nodes'].items():
        mine = ours.get(key)
        if not mine:
            continue
        if node['name'].strip().lower() != mine['name'].strip().lower() and not node.get('isOnlyImage'):
            sys.exit(f'Point {key} is "{node["name"]}" there and "{mine["name"]}" here')
        if not node.get('isOnlyImage'):
            frame = art_key(node['nodeOverlay']['unalloc']) if node.get('nodeOverlay') else ''
            nodes[key] = [art_key(node['icon']), *([frame] if frame else [])]
        if node.get('unlockConstraint'):
            locks.setdefault(tuple(node['unlockConstraint']['nodes']), []).append(int(key))
        if node.get('activeEffectImage') and not node.get('ascendancyName'):
            near = [link['id'] for link in node['connections']] + linked_from[node['skill']]
            named = [n for n in near if tree['nodes'].get(str(n), {}).get('isNotable')]
            lit_by = [node['skill']] if node.get('isNotable') else named
            patterns.append([art_key(node['activeEffectImage']), *map(round, places[key]), lit_by])
        for link in node['connections']:
            other = str(link['id'])
            if other not in ours or other not in tree['nodes']:
                continue
            bend = bend_between(key, other, link['orbit'], radii, places, tree)
            if bend is not None:
                bends.append([int(key), int(other), round(bend)])
    return {'nodes': nodes, 'bends': bends, 'patterns': patterns, 'locks': [[list(by), ids] for by, ids in locks.items()]}


def atlas_paths(repoe):
    """The full path of each drawing our Atlas asks for, read from the point that asks for it."""
    ours = json.loads(ATLAS.read_text('utf8'))
    version = (repoe / 'version.txt').read_text('utf8').strip()
    if version != ours['version']:
        sys.exit(f'That Atlas is of {version} and ours of {ours["version"]}')
    theirs = json.loads((repoe / 'data/passive_skill_trees/Atlas.json').read_text('utf8'))['passives']
    paths = {}
    for node in (node for tree in ours['trees'] for node in tree['nodes'] if 'icon' in node):
        path = theirs[str(node['id'])]['icon']
        if Path(path.lower()).stem != node['icon'] or paths.setdefault(node['icon'], path) != path:
            sys.exit(f'Atlas point {node["id"]} asks for {node["icon"]} here and for {path} there')
    return paths


def atlas_picture(folder, known, path):
    """One drawing of the Atlas, only when its bytes are the ones that were checked."""
    if path.lower() in ATLAS_ALONE:
        name, expected = ATLAS_ALONE[path.lower()]
        file = folder / name
    elif path in known:
        file = folder / ATLAS_ART / known[path].removeprefix('/')
        expected = file.stem
    else:
        sys.exit(f'No drawing for {path}')
    if not hashlib.sha256(file.read_bytes()).hexdigest().startswith(expected):
        sys.exit(f'{file.name} is not the file that was checked')
    return Image.open(file).convert('RGBA')


def line_colours(source):
    """The colours across the game's straight lines, edge to edge, for lines drawn at any size."""
    found = {}
    for art in ('Character', 'CharacterAscendancy'):
        for state in ('normal', 'intermediate', 'intermediateactive'):
            image = Image.open(source / f'{art}_orbit_{state}0.png').convert('RGBA')
            middle = image.width // 2
            across = image.crop((middle - 8, 0, middle + 8, image.height)).resize((1, image.height), Image.BOX)
            found[f'{art} {state}'] = [image.size, [across.getpixel((0, y)) for y in range(image.height)]]
    return found


def main():
    source = Path(sys.argv[1]).resolve()
    if (source / 'tree.lua').read_bytes().replace(b'\r\n', b'\n') != ENGINE_TREE.read_bytes().replace(b'\r\n', b'\n'):
        sys.exit("This tree.lua is not the app's own (resources/pob-engine): take the same version.")
    tree = json.loads((source / 'tree.json').read_text('utf8'))
    coords = tree['ddsCoords']
    if '--lines' in sys.argv:
        for name, colours in line_colours(source).items():
            print(name, colours)
        return
    repoe, atlas_folder = Path(sys.argv[2]), Path(sys.argv[3])
    atlas_icons = atlas_paths(repoe)
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.iterdir():
        old.unlink()
    layout = layout_of(tree)
    art = Art(source, coords)

    used = {node[0] for node in layout['nodes'].values()}
    for node in tree['nodes'].values():
        if node.get('isAttribute'):
            used |= {art_key(option['icon']) for option in node['options']}
    # The Atlas uses a few of the same drawings; the others of it come from their own folder.
    drawn_here = {art_key(name) for sheet, names in coords.items() if sheet.startswith('skills_') for name in names}
    shared = {icon: art_key(path) for icon, path in atlas_icons.items() if art_key(path) in drawn_here}
    used |= set(shared.values())
    known = json.loads((atlas_folder / ATLAS_ART / 'atlas-trees/v2/art.json').read_text('utf8'))
    atlas = [(f'atlas/{icon}', atlas_picture(atlas_folder, known, path))
             for icon, path in sorted(atlas_icons.items()) if icon not in shared]
    blank = art_key('Art/2DArt/SkillIcons/passives/MasteryBlank.dds')
    where = defaultdict(list)
    for sheet_name, names in coords.items():
        if sheet_name.startswith('skills_'):
            for name in names:
                if art_key(name) in used and art_key(name) != blank:
                    where[int(sheet_name.split('_')[1])].append((name, sheet_name))
    big = [one for size, all_ in sorted(where.items()) if size > 64 for one in all_]
    art.pack('icons-128.webp', big, (128, 128), quality=82)
    art.pack('icons-64.webp', where[64], (64, 64), quality=84)
    lost = used - set(art.index['art']) - {blank, ''}
    if lost:
        sys.exit(f'No drawing for {sorted(lost)}')

    for icon, key in sorted(shared.items()):
        art.index['art'][f'atlas/{icon}'] = art.index['art'][key]
    for cell, one_size in ((128, [one for one in atlas if one[1].width >= 128]),
                           (88, [one for one in atlas if one[1].width < 128])):
        art.pack_pictures(f'atlas-{cell}.webp', one_size, cell, quality=82)
    print(f'Atlas icons: {len(shared)} shared and {len(atlas)} of its own')

    frames = {frame for node in layout['nodes'].values() for frame in node[1:]}
    states = lambda frame: {frame.replace(end, new) for end in ('normal', 'unallocated')
                            for new in (end, 'canallocate', 'allocated', 'active')}
    wanted = {name for frame in frames for name in states(frame)}
    wanted |= {art_key(name) for overlay in tree['nodeOverlay'].values() for name in overlay.values()}
    wanted.add(art_key('AscendancyMiddle'))
    by_size = defaultdict(list)
    for sheet_name, names in coords.items():
        if sheet_name.startswith('group-background_'):
            for name in names:
                if art_key(name) in wanted:
                    by_size[sheet_name].append((name, sheet_name))
    for sheet_name, names in sorted(by_size.items()):
        width, height = sheet_name.split('_')[1:3]
        first = coords[sheet_name][names[0][0]]
        art.pack(f'frames-{width}x{height}.webp', names, (first[2], first[3]), quality=90, alpha_quality=100)

    jewels = 'jewel-sockets_160_164_BC7.dds.zst'
    art.pack('jewels.webp', [(name, jewels) for name in coords[jewels]], (151, 152), quality=86)
    emblems = [(f'emblem/{name}', Image.open(repoe / f'data/Art/2DItems/{file}.webp').convert('RGBA'))
               for name, file in EMBLEMS.items()]
    art.pack_pictures('emblems.webp', emblems, 128, quality=86)
    ring = 'ascendancy-background_4008_4008_BC7.dds.zst'
    art.alone('ring.webp', 'BGTree', ring, (1600, 1600), quality=78)
    art.alone('ring-active.webp', 'BGTreeActive', ring, (1600, 1600), quality=78)
    classes = 'ascendancy-background_1500_1500_BC7.dds.zst'
    done = {}
    for name, place in sorted(coords[classes].items()):
        number = place if isinstance(place, int) else place[4]
        if number in done:
            art.index['art'][art_key(name)] = art.index['art'][done[number]]
            continue
        done[number] = art_key(name)
        file = 'class-' + name.removeprefix('Classes').lower().replace(' ', '-') + '.webp'
        art.alone(file, name, classes, (960, 960), quality=76)
    pattern_sheet = 'mastery-active-effect_784_776_BC7.dds.zst'
    drawn = {pattern[0] for pattern in layout['patterns']}
    names = [(name, pattern_sheet) for name in coords[pattern_sheet] if art_key(name) in drawn]
    art.pack('patterns.webp', names, (320, 317), quality=72)

    (OUT / 'index.json').write_text(json.dumps(art.index, separators=(',', ':')) + '\n', 'utf8')
    (OUT / 'tree-1_0.json').write_text(json.dumps(layout, separators=(',', ':')) + '\n', 'utf8')
    files = sorted(OUT.iterdir())
    total = sum(file.stat().st_size for file in files)
    for file in files:
        print(f'{file.stat().st_size:>9} {file.name}')
    print(f'{total:>9} in {len(files)} files')
    if total > MOST_BYTES:
        sys.exit('More than 25 MB')


main()
