#!/usr/bin/env python3
"""Download the CC0 assets (Poly Haven) and Soldier.glb (three.js examples). Re-runnable.
--sans-4k skips uhd/ (only used by ?q=ultra), for the online version."""
import json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
UA = {'User-Agent': 'game-asset-fetcher'}
TEXTURES = ('leafy_grass coast_sand_01 forest_ground_04 brown_mud_03 asphalt_02 '
            'gravel_concrete_03 red_brick_03 painted_plaster_wall grey_roof_01 roof_09 '
            'corrugated_iron_02 concrete_wall_008 weathered_planks rock_face_03').split()
MODELS = ('grass_medium_01 grass_medium_02 shrub_02 shrub_04 fern_02 boulder_01 street_lamp_01 '
          'street_lamp_02 fire_hydrant concrete_road_barrier modular_chainlink_fence modular_wooden_pier '
          'lateral_sea_marker ocean_buoy lifebuoy life_jacket Barrel_01 Barrel_02 wooden_crate_01 '
          'metal_jerrycan metal_tool_chest steel_frame_shelves_01 worn_metal_rack tool_cart '
          'portable_generator old_military_compressor utility_box_01 exterior_aircon_unit '
          'wooden_picnic_table metal_trash_can covered_car korean_fire_extinguisher_01 old_tyre '
          'propane_tank hand_truck medical_box plastic_crate_01 '
          'portable_welding_cart drill_press_01 metal_stool_01 cement_bag outdoor_table_chair_set_01 '
          'plastic_monobloc_chair_01 water_manhole_cover wooden_ladder old_military_crate ammo_box plastic_jerrycan '
          'rubber_boots trashbag cardboard_box_01 dead_tree_trunk dry_branches_medium_01 sand_rocks_small_01 '
          'tree_stump_01 planter_box_01 potted_plant_01 potted_plant_02 portable_searchlight wooden_bucket_01 '
          'metal_toolbox watering_can_metal_01 wooden_barrels_01').split()
HDRIS = {'clear': 'kloofendal_48d_partly_cloudy_puresky', 'overcast': 'kloofendal_overcast_puresky'}
FOLIAGE = {'pine_tree_01': ['twig_diff', 'twig_alpha', 'bark_diff', 'bark_nor_gl'],
           'tree_small_02': ['leaves_diff', 'leaves_alpha']}

# scène ferme/ : textures 2K dans hd/, modèles en 1K
FERME_TEX = ('brown_mud_dry brown_mud_rocks_01 forest_floor withered_grass rusty_metal_04 rust_coarse_01 '
             'wood_peeling_paint_weathered rough_wood decrepit_wallpaper concrete_layers_02 dirty_concrete '
             'worn_plaster_wall damaged_plaster brick_wall_10 concrete_pavement cracked_concrete').split()
# immeuble visitable de la ville : couleur et relief seulement
IMMEUBLE_TEX = ('floor_tiles_06 long_white_tiles square_tiles_03 dirty_carpet velour_velvet dry_ground_01 red_sand '
                'herringbone_parquet interior_tiles').split()
FERME_MODELS = ('barrel_03 rusted_wheel_rim_01 Rockingchair_01 industrial_wall_lamp small_lpg_tank '
                'nettle_plant shrub_03 barrel_stove wooden_crate_02 rusted_spade_01 vintage_day_bed old_bed_frame Television_01 painted_wooden_table '
                'painted_wooden_chair_01 painted_wooden_cabinet painted_wooden_cabinet_02 wooden_bookshelf_worn electric_stove WoodenTable_01 ArmChair_01 '
                'vintage_radio_transceiver metal_office_desk power_box_01 utility_box_02 russian_food_cans_01 can_rusted wooden_military_crate '
                'vintage_oil_lamp Lantern_01 wall_clock pot_enamel_01 metal_stool_02 bench_vice_01 industrial_pastic_container industrial_storage_cart oil_tin '
                'service_pistol bar_chair_round_01 Chandelier_01 Chandelier_03 wine_bottles_01 CashRegister_01 wooden_display_shelves_01 '
                'steel_frame_shelves_03 CoffeeCart_01 Sofa_01 sofa_02 planter_box_02 pachira_aquatica_01 television_02 boombox vintage_suitcase '
                'marble_bust_01 WetFloorSign_01 rubber_duck_toy quiver_tree_01 quiver_tree_02 namaqualand_boulder_02 namaqualand_boulder_03 '
                'namaqualand_boulder_05 wild_rooibos_bush dead_quiver_trunk filmstrip_projector_8mm round_wooden_table_01 dining_chair_02 '
                'wheelchair_01 modern_arm_chair_01 weed_plant_02 stone_01').split()
FERME_HDRI = 'drackenstein_quarry_puresky'

def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120).read()

def save(url, path):
    if os.path.exists(path) and os.path.getsize(path):
        return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    data = get(url)
    with open(path + '.part', 'wb') as f:
        f.write(data)
    os.replace(path + '.part', path)

# fiches de toutes les ressources, demandées en parallèle
NAMES = list(dict.fromkeys(TEXTURES + MODELS + list(HDRIS.values()) + list(FOLIAGE) + FERME_TEX + IMMEUBLE_TEX + FERME_MODELS + [FERME_HDRI]))
with ThreadPoolExecutor(8) as ex:
    INFO = dict(zip(NAMES, ex.map(lambda a: json.loads(get('https://api.polyhaven.com/files/' + a)), NAMES)))
def files(a):
    return INFO[a]

jobs = []
for t in TEXTURES:
    d = files(t)
    for key, short in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('arm', 'arm')):
        jobs.append((d[key]['1k']['jpg']['url'], f'{ROOT}/textures/{t}/{short}.jpg'))
for m in MODELS:
    g = files(m)['gltf']['1k']['gltf']
    jobs.append((g['url'], f'{ROOT}/models/{m}/{m}.gltf'))
    for rel, inc in g['include'].items():
        if '..' in rel or rel.startswith('/'):
            sys.exit('unsafe path ' + rel)
        jobs.append((inc['url'], f'{ROOT}/models/{m}/{rel}'))
    if m.startswith('grass'):
        jobs.append((files(m)['Alpha']['1k']['png']['url'], f'{ROOT}/models/{m}/alpha.png'))
for name, h in HDRIS.items():
    jobs.append((files(h)['hdri']['2k']['hdr']['url'], f'{ROOT}/hdri/{name}.hdr'))
for a, keys in FOLIAGE.items():
    d = files(a)
    for k in keys:
        jobs.append((d[k]['1k']['png' if 'alpha' in k else 'jpg']['url'], f'{ROOT}/foliage/{a}_{k}.{"png" if "alpha" in k else "jpg"}'))
jobs.append(('https://raw.githubusercontent.com/mrdoob/three.js/r188/examples/models/gltf/Soldier.glb',
             f'{ROOT}/character/Soldier.glb'))

# hd/ (2K) is used by ?q=high; uhd/ (4K ground and sky) only by ?q=ultra
UHD = '--sans-4k' not in sys.argv
GROUND_4K = 'leafy_grass coast_sand_01 asphalt_02 forest_ground_04 brown_mud_03'.split() if UHD else []
for t in TEXTURES:
    d = files(t)
    for key, short in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('arm', 'arm')):
        jobs.append((d[key]['2k']['jpg']['url'], f'{ROOT}/hd/textures/{t}/{short}.jpg'))
        if t in GROUND_4K:
            jobs.append((d[key]['4k']['jpg']['url'], f'{ROOT}/uhd/textures/{t}/{short}.jpg'))
for name, h in HDRIS.items() if UHD else ():
    jobs.append((files(h)['hdri']['4k']['hdr']['url'], f'{ROOT}/uhd/hdri/{name}.hdr'))

for t in FERME_TEX:
    d = files(t)
    for key, short in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('arm', 'arm')):
        jobs.append((d[key]['2k']['jpg']['url'], f'{ROOT}/hd/textures/{t}/{short}.jpg'))
for t in IMMEUBLE_TEX:
    d = files(t)
    for key, short in (('Diffuse', 'diff'), ('nor_gl', 'nor')):
        jobs.append((d[key]['1k']['jpg']['url'], f'{ROOT}/textures/{t}/{short}.jpg'))
for m in FERME_MODELS:
    g = files(m)['gltf']['1k']['gltf']
    jobs.append((g['url'], f'{ROOT}/models/{m}/{m}.gltf'))
    for rel, inc in g['include'].items():
        if '..' in rel or rel.startswith('/'):
            sys.exit('unsafe path ' + rel)
        jobs.append((inc['url'], f'{ROOT}/models/{m}/{rel}'))
jobs.append((files(FERME_HDRI)['hdri']['2k']['hdr']['url'], f'{ROOT}/hdri/soir.hdr'))

with ThreadPoolExecutor(8) as ex:
    list(ex.map(lambda j: save(*j), jobs))
print('ok', len(jobs), 'files')
