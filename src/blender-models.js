import * as THREE from 'three';
import { createCampusGltfLoader, bindSharedBlenderMaterials, loadCyclesBakeTexture } from './gltf-loader.js';
import { mergeGeometries } from '../vendor/utils/BufferGeometryUtils.js';

/**
 * Blender GLB 模板按需缓存与包围盒归一化。
 * 仅在清单登记了模型时才触发网络请求；未登记时静默回退到程序化几何体。
 * 预算上限按类别以 KB 计，配合站点 50 MB 总体积限制使用。
 */

export const BLENDER_BUDGET_LIMITS_KB = Object.freeze({
  lego: 80,
  gates: 200,
  scooters: 150,
  weapons: 150,
  trees: 150,
  statues: 200,
  buildings: 300,
});

export const BLENDER_MODEL_MANIFEST = {
  statues: {
    cauldron: {
      url: './assets/models/blender/statues/cauldron.glb',
      campus: 'hehuachi',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/cauldron_bake.webp',
    },
    motto_stone: {
      url: './assets/models/blender/statues/motto_stone.glb',
      campus: 'hehuachi',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/motto_stone_bake.webp',
    },
    abstract_sculpture: {
      url: './assets/models/blender/statues/abstract_sculpture.glb',
      campus: 'wenhuilu',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/abstract_sculpture_bake.webp',
    },
    eternal_song: {
      url: './assets/models/blender/statues/eternal_song.glb',
      campus: 'hehuachi',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/eternal_song_bake.webp',
    },
    yzj_calligraphy: {
      url: './assets/models/blender/statues/yzj_calligraphy.glb',
      campus: 'yangzijin',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/yzj_calligraphy_bake.webp',
    },
    statue_sun_weimin: {
      url: './assets/models/blender/statues/statue_sun_weimin.glb',
      campus: 'shouxi',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/statue_sun_weimin_bake.webp',
    },
    statue_ren_zhongmin: {
      url: './assets/models/blender/statues/statue_ren_zhongmin.glb',
      campus: 'shouxi',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/statue_ren_zhongmin_bake.webp',
    },
    statue_cheng_kejian: {
      url: './assets/models/blender/statues/statue_cheng_kejian.glb',
      campus: 'wenhuilu',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/statue_cheng_kejian_bake.webp',
    },
    statue_zhang_jian: {
      url: './assets/models/blender/statues/statue_zhang_jian.glb',
      campus: 'wenhuilu',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/statue_zhang_jian_bake.webp',
    },
    statue_feng_huanwen: {
      url: './assets/models/blender/statues/statue_feng_huanwen.glb',
      campus: 'wenhuilu',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/statue_feng_huanwen_bake.webp',
    },
    statue_fang_dingyi: {
      url: './assets/models/blender/statues/statue_fang_dingyi.glb',
      campus: 'wenhuilu',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/statue_fang_dingyi_bake.webp',
    },
    statue_confucius: {
      url: './assets/models/blender/statues/statue_confucius.glb',
      campus: 'yangzijin',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/statue_confucius_bake.webp',
    },
    statue_marx_engels: {
      url: './assets/models/blender/statues/statue_marx_engels.glb',
      campus: 'jiangyangnan',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/statue_marx_engels_bake.webp',
    },
  },
  gates: {
    shouxi_east_gate: {
      url: './assets/models/blender/gates/shouxi_east_gate.glb',
      campus: 'shouxi',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/shouxi_east_gate_bake.webp',
    },
    shouxi_south_gate_core: {
      url: './assets/models/blender/gates/shouxi_south_gate_core.glb',
      campus: 'shouxi',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/shouxi_south_gate_core_bake.webp',
    },
    hehuachi_north_gate: {
      url: './assets/models/blender/gates/hehuachi_north_gate.glb',
      campus: 'hehuachi',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/hehuachi_north_gate_bake.webp',
    },
    wenhuilu_south_gate: {
      url: './assets/models/blender/gates/wenhuilu_south_gate.glb',
      campus: 'wenhuilu',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/wenhuilu_south_gate_bake.webp',
    },
    hehuachi_east_gate: {
      url: './assets/models/blender/gates/hehuachi_east_gate.glb',
      campus: 'hehuachi',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/hehuachi_east_gate_bake.webp',
    },
    hehuachi_south_gate: {
      url: './assets/models/blender/gates/hehuachi_south_gate.glb',
      campus: 'hehuachi',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/hehuachi_south_gate_bake.webp',
    },
    yangzijin_se_gate: {
      url: './assets/models/blender/gates/yangzijin_se_gate.glb',
      campus: 'yangzijin',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/yangzijin_se_gate_bake.webp',
    },
    yangzijin_sw_gate: {
      url: './assets/models/blender/gates/yangzijin_sw_gate.glb',
      campus: 'yangzijin',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/yangzijin_sw_gate_bake.webp',
    },
    jyb_south_gate: {
      url: './assets/models/blender/gates/jyb_south_gate.glb',
      campus: 'jiangyangbei',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/jyb_south_gate_bake.webp',
    },
    jyn_north_gate: {
      url: './assets/models/blender/gates/jyn_north_gate.glb',
      campus: 'jiangyangnan',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/jyn_north_gate_bake.webp',
    },
    shouxi_west1_gate: {
      url: './assets/models/blender/gates/shouxi_west1_gate.glb',
      campus: 'shouxi',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/shouxi_west1_gate_bake.webp',
    },
    shouxi_west2_gate: {
      url: './assets/models/blender/gates/shouxi_west2_gate.glb',
      campus: 'shouxi',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/shouxi_west2_gate_bake.webp',
    },
    shouxi_niansi_gate: {
      url: './assets/models/blender/gates/shouxi_niansi_gate.glb',
      campus: 'shouxi',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/shouxi_niansi_gate_bake.webp',
    },
    yangzijin_east_gate: {
      url: './assets/models/blender/gates/yangzijin_east_gate.glb',
      campus: 'yangzijin',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/yangzijin_east_gate_bake.webp',
    },
    yangzijin_west_gate: {
      url: './assets/models/blender/gates/yangzijin_west_gate.glb',
      campus: 'yangzijin',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/yangzijin_west_gate_bake.webp',
    },
    jyb_north_gate: {
      url: './assets/models/blender/gates/jyb_north_gate.glb',
      campus: 'jiangyangbei',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/jyb_north_gate_bake.webp',
    },
    wenhuilu_side_gate: {
      url: './assets/models/blender/gates/wenhuilu_side_gate.glb',
      campus: 'wenhuilu',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/wenhuilu_side_gate_bake.webp',
    },
  },
  buildings: {
    pavilion_touhong: {
      url: './assets/models/blender/buildings/pavilion_touhong.glb',
      campus: 'shouxi',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/pavilion_touhong_bake.webp',
    },
    pavilion_yangshi: {
      url: './assets/models/blender/buildings/pavilion_yangshi.glb',
      campus: 'shouxi',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/pavilion_yangshi_bake.webp',
    },
    pavilion_siyuan: {
      url: './assets/models/blender/buildings/pavilion_siyuan.glb',
      campus: 'yangzijin',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/pavilion_siyuan_bake.webp',
    },
    pavilion_chunhui: {
      url: './assets/models/blender/buildings/pavilion_chunhui.glb',
      campus: 'yangzijin',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/pavilion_chunhui_bake.webp',
    },
    pavilion_huxin: {
      url: './assets/models/blender/buildings/pavilion_huxin.glb',
      campus: 'jiangyangnan',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/pavilion_huxin_bake.webp',
    },
    pavilion_waterside_red: {
      url: './assets/models/blender/buildings/pavilion_waterside_red.glb',
      campus: ['wenhuilu', 'hehuachi'],
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/pavilion_waterside_red_bake.webp',
    },
    bridge_jiangnan_arch: {
      url: './assets/models/blender/buildings/bridge_jiangnan_arch.glb',
      campus: ['shouxi', 'wenhuilu', 'jiangyangnan', 'hehuachi'],
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/bridge_jiangnan_arch_bake.webp',
    },
    shouxi_jingwen_library: {
      url: './assets/models/blender/buildings/shouxi_jingwen_library.glb',
      campus: 'shouxi',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/shouxi_jingwen_library_bake.webp',
    },
    yangzijin_zhaowen_library: {
      url: './assets/models/blender/buildings/yangzijin_zhaowen_library.glb',
      campus: 'yangzijin',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/yangzijin_zhaowen_library_bake.webp',
    },
    yangzijin_sports_center: {
      url: './assets/models/blender/buildings/yangzijin_sports_center.glb',
      campus: 'yangzijin',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/yangzijin_sports_center_bake.webp',
    },
    yangzijin_wenjin_hall: {
      url: './assets/models/blender/buildings/yangzijin_wenjin_hall.glb',
      campus: 'yangzijin',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/yangzijin_wenjin_hall_bake.webp',
    },
    yangzijin_wencui_hall: {
      url: './assets/models/blender/buildings/yangzijin_wencui_hall.glb',
      campus: 'yangzijin',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/yangzijin_wencui_hall_bake.webp',
    },
    shouxi_chemistry_hall: {
      url: './assets/models/blender/buildings/shouxi_chemistry_hall.glb',
      campus: 'shouxi',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/shouxi_chemistry_hall_bake.webp',
    },
    shouxi_twin_brick_hall: {
      url: './assets/models/blender/buildings/shouxi_twin_brick_hall.glb',
      campus: 'shouxi',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/shouxi_twin_brick_hall_bake.webp',
    },
    shouxi_tenghua_hall: {
      url: './assets/models/blender/buildings/shouxi_tenghua_hall.glb',
      campus: 'shouxi',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/shouxi_tenghua_hall_bake.webp',
    },
    wenhuilu_life_science: {
      url: './assets/models/blender/buildings/wenhuilu_life_science.glb',
      campus: 'wenhuilu',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/wenhuilu_life_science_bake.webp',
    },
    wenhuilu_old_lib_south: {
      url: './assets/models/blender/buildings/wenhuilu_old_lib_south.glb',
      campus: 'wenhuilu',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/wenhuilu_old_lib_south_bake.webp',
    },
    jyb_library_017: {
      url: './assets/models/blender/buildings/jyb_library_017.glb',
      campus: 'jiangyangbei',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/jyb_library_017_bake.webp',
    },
    jyb_intl_teaching_016: {
      url: './assets/models/blender/buildings/jyb_intl_teaching_016.glb',
      campus: 'jiangyangbei',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/jyb_intl_teaching_016_bake.webp',
    },
    jyb_new_teaching_005: {
      url: './assets/models/blender/buildings/jyb_new_teaching_005.glb',
      campus: 'jiangyangbei',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/jyb_new_teaching_005_bake.webp',
    },
    jyn_old_library_013: {
      url: './assets/models/blender/buildings/jyn_old_library_013.glb',
      campus: 'jiangyangnan',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/jyn_old_library_013_bake.webp',
    },
    jyn_old_gym_020: {
      url: './assets/models/blender/buildings/jyn_old_gym_020.glb',
      campus: 'jiangyangnan',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/jyn_old_gym_020_bake.webp',
    },
    jyn_old_teaching_004: {
      url: './assets/models/blender/buildings/jyn_old_teaching_004.glb',
      campus: 'jiangyangnan',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/jyn_old_teaching_004_bake.webp',
    },
    wenhuilu_history_hall: {
      url: './assets/models/blender/buildings/wenhuilu_history_hall.glb',
      campus: 'wenhuilu',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/wenhuilu_history_hall_bake.webp',
    },
    wenhuilu_grand_hall: {
      url: './assets/models/blender/buildings/wenhuilu_grand_hall.glb',
      campus: 'wenhuilu',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/wenhuilu_grand_hall_bake.webp',
    },
    hehuachi_main_tower: {
      url: './assets/models/blender/buildings/hehuachi_main_tower.glb',
      campus: 'hehuachi',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/hehuachi_main_tower_bake.webp',
    },
    hehuachi_yifu_library: {
      url: './assets/models/blender/buildings/hehuachi_yifu_library.glb',
      campus: 'hehuachi',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/hehuachi_yifu_library_bake.webp',
    },
    hehuachi_activity_center: {
      url: './assets/models/blender/buildings/hehuachi_activity_center.glb',
      campus: 'hehuachi',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/hehuachi_activity_center_bake.webp',
    },
    hehuachi_admin_building: {
      url: './assets/models/blender/buildings/hehuachi_admin_building.glb',
      campus: 'hehuachi',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/hehuachi_admin_building_bake.webp',
    },
    hehuachi_gym: {
      url: './assets/models/blender/buildings/hehuachi_gym.glb',
      campus: 'hehuachi',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/hehuachi_gym_bake.webp',
    },
  },
  lego: {
    pergola_wisteria_bay: {
      url: './assets/models/blender/lego/pergola_wisteria_bay.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
      bakeMap: './assets/textures/bakes/pergola_wisteria_bay_bake.webp',
    },
    ac_unit: {
      url: './assets/models/blender/lego/ac_unit.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
    },
    roof_hvac: {
      url: './assets/models/blender/lego/roof_hvac.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
    },
    lamp_magnolia: {
      url: './assets/models/blender/lego/lamp_magnolia.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
    },
    lamp_palace: {
      url: './assets/models/blender/lego/lamp_palace.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
    },
    lamp_modern: {
      url: './assets/models/blender/lego/lamp_modern.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
    },
    stone_bench: {
      url: './assets/models/blender/lego/stone_bench.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
    },
    stone_bollard: {
      url: './assets/models/blender/lego/stone_bollard.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
    },
    eave_corner_jiangnan: {
      url: './assets/models/blender/lego/eave_corner_jiangnan.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
    },
    republican_dormer: {
      url: './assets/models/blender/lego/republican_dormer.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
    },
    entry_canopy_modern: {
      url: './assets/models/blender/lego/entry_canopy_modern.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
    },
    column_capital_classic: {
      url: './assets/models/blender/lego/column_capital_classic.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
    },
    balustrade_stone_seg: {
      url: './assets/models/blender/lego/balustrade_stone_seg.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
    },
    roof_skylight_prism: {
      url: './assets/models/blender/lego/roof_skylight_prism.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
    },
    roof_water_tank: {
      url: './assets/models/blender/lego/roof_water_tank.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
    },
    campus_wayfinding_sign: {
      url: './assets/models/blender/lego/campus_wayfinding_sign.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
    },
    planter_granite_box: {
      url: './assets/models/blender/lego/planter_granite_box.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: true,
    },
  },
  scooters: {
    turtle: {
      url: './assets/models/blender/scooters/turtle.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: false,
    },
    classic: {
      url: './assets/models/blender/scooters/classic.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: false,
    },
    ebike: {
      url: './assets/models/blender/scooters/ebike.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: false,
    },
  },
  weapons: {
    rifle: {
      url: './assets/models/blender/weapons/rifle.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: false,
      castShadow: false,
      receiveShadow: false,
    },
    shotgun: {
      url: './assets/models/blender/weapons/shotgun.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: false,
      castShadow: false,
      receiveShadow: false,
    },
    crowbar: {
      url: './assets/models/blender/weapons/crowbar.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: false,
      castShadow: false,
      receiveShadow: false,
    },
  },
  trees: {
    tree_broadleaf_a: {
      url: './assets/models/blender/trees/tree_broadleaf_a.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: false,
    },
    tree_broadleaf_b: {
      url: './assets/models/blender/trees/tree_broadleaf_b.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: false,
    },
    tree_metasequoia: {
      url: './assets/models/blender/trees/tree_metasequoia.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: false,
    },
    tree_cedar: {
      url: './assets/models/blender/trees/tree_cedar.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: false,
    },
    tree_willow: {
      url: './assets/models/blender/trees/tree_willow.glb',
      campus: 'all',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: false,
    },
    ancient_ginkgo: {
      url: './assets/models/blender/trees/ancient_ginkgo.glb',
      campus: ['shouxi', 'wenhuilu'],
      bakeMap: './assets/textures/bakes/ancient_ginkgo_bake.webp',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: false,
    },
    ancient_huai: {
      url: './assets/models/blender/trees/ancient_huai.glb',
      campus: 'shouxi',
      bakeMap: './assets/textures/bakes/ancient_huai_bake.webp',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: false,
    },
    ancient_podocarpus: {
      url: './assets/models/blender/trees/ancient_podocarpus.glb',
      campus: 'shouxi',
      bakeMap: './assets/textures/bakes/ancient_podocarpus_bake.webp',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: false,
    },
    ancient_juniper: {
      url: './assets/models/blender/trees/ancient_juniper.glb',
      campus: 'shouxi',
      bakeMap: './assets/textures/bakes/ancient_juniper_bake.webp',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: false,
    },
    ancient_crape: {
      url: './assets/models/blender/trees/ancient_crape.glb',
      campus: 'shouxi',
      bakeMap: './assets/textures/bakes/ancient_crape_bake.webp',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: false,
    },
    ancient_boxwood: {
      url: './assets/models/blender/trees/ancient_boxwood.glb',
      campus: 'shouxi',
      bakeMap: './assets/textures/bakes/ancient_boxwood_bake.webp',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: false,
    },
    ancient_camphor: {
      url: './assets/models/blender/trees/ancient_camphor.glb',
      campus: 'wenhuilu',
      bakeMap: './assets/textures/bakes/ancient_camphor_bake.webp',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: false,
    },
    ancient_euonymus: {
      url: './assets/models/blender/trees/ancient_euonymus.glb',
      campus: 'wenhuilu',
      bakeMap: './assets/textures/bakes/ancient_euonymus_bake.webp',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: false,
    },
    ancient_poplar: {
      url: './assets/models/blender/trees/ancient_poplar.glb',
      campus: 'wenhuilu',
      bakeMap: './assets/textures/bakes/ancient_poplar_bake.webp',
      targetHeight: null,
      centerXZ: false,
      groundY: null,
      yaw: 0,
      bindShared: false,
    },
  },
};

/** 模板缓存：key 为归一化参数 JSON，value 为加载 Promise（避免并发重复请求）。 */
const templateCache = new Map();

/** 已解析完成的模板缓存：key 与 templateCache 一致，供同步读取已预载模型。 */
const resolvedCache = new Map();

function buildTemplateCacheKey(url, spec) {
  const {
    targetHeight = null,
    centerXZ = true,
    groundY = 0,
    yaw = 0,
    bindShared = true,
    castShadow = true,
    receiveShadow = true,
    bakeMap = null,
  } = spec || {};
  return JSON.stringify({
    url,
    targetHeight,
    centerXZ,
    groundY,
    yaw,
    bindShared,
    castShadow,
    receiveShadow,
    bakeMap,
  });
}

/**
 * 登记一个 Blender 模型规格（浅拷贝保存）。
 * spec 常用字段：url、campus（'all' 或校区 id）、可选归一化参数。
 */
export function registerBlenderModel(category, key, spec) {
  if (!BLENDER_MODEL_MANIFEST[category]) {
    BLENDER_MODEL_MANIFEST[category] = {};
  }
  BLENDER_MODEL_MANIFEST[category][key] = { ...spec };
}

/** 判断某类别下是否存在已登记的模型规格（不触发加载）。 */
export function hasBlenderModel(category, key) {
  return Boolean(BLENDER_MODEL_MANIFEST[category]?.[key]);
}

/**
 * 加载并归一化单个 GLB 模板。
 * - holder 承担 yaw 旋转与归一化位移/缩放，norm 作为返回给实例化克隆的根节点。
 * - 目标高度 > 0 时等比缩放到该高度；min.y 对齐 groundY；centerXZ 时水平居中。
 * - 几何体标记 userData.shared = true，确保切换校区清理场景时不释放缓存中的 GPU 缓冲。
 * - 失败时清除缓存键、console.warn 并返回 null，由调用方回退程序化模型。
 */
export async function loadBlenderModelTemplate(
  url,
  {
    targetHeight = null,
    centerXZ = true,
    groundY = 0,
    yaw = 0,
    bindShared = true,
    castShadow = true,
    receiveShadow = true,
    bakeMap = null,
  } = {}
) {
  const cacheKey = buildTemplateCacheKey(url, {
    targetHeight,
    centerXZ,
    groundY,
    yaw,
    bindShared,
    castShadow,
    receiveShadow,
    bakeMap,
  });

  if (templateCache.has(cacheKey)) {
    return templateCache.get(cacheKey);
  }

  const task = (async () => {
    try {
      const gltf = await createCampusGltfLoader().loadAsync(url);
      const scene = gltf.scene || gltf.scenes?.[0];
      if (!scene) throw new Error(`GLB 缺少场景: ${url}`);

      const holder = new THREE.Group();
      holder.name = 'blender-holder';
      holder.rotation.y = yaw;
      holder.add(scene);

      // 先量取原始尺寸，决定是否按目标高度等比缩放
      holder.updateMatrixWorld(true);
      const rawBox = new THREE.Box3().setFromObject(holder);
      const rawSize = rawBox.getSize(new THREE.Vector3());
      if (targetHeight > 0 && rawSize.y > 1e-6) {
        holder.scale.setScalar(targetHeight / rawSize.y);
      }

      // 缩放后重新量取包围盒，用于地面贴合、水平居中与返回尺寸
      holder.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(holder);
      const finalSize = box.getSize(new THREE.Vector3());

      if (centerXZ) {
        holder.position.x -= (box.min.x + box.max.x) * 0.5;
        holder.position.z -= (box.min.z + box.max.z) * 0.5;
      }
      if (groundY !== null && groundY !== undefined) {
        holder.position.y += groundY - box.min.y;
      }
      holder.updateMatrixWorld(true);

      const norm = new THREE.Group();
      norm.name = 'blender-norm';
      norm.add(holder);

      const bakeTex = bakeMap ? await loadCyclesBakeTexture(bakeMap) : null;
      if (bindShared) {
        bindSharedBlenderMaterials(norm, { bakeTex });
      }

      const slots = [];
      norm.traverse((obj) => {
        if (!obj.isMesh) return;
        obj.castShadow = castShadow;
        obj.receiveShadow = receiveShadow;
        if (obj.geometry) {
          if (!obj.geometry.userData) obj.geometry.userData = {};
          obj.geometry.userData.shared = true;
        }
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            if (!mat) continue;
            if (!mat.userData) mat.userData = {};
            mat.userData.shared = true;
            for (const mapKey of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'bumpMap', 'aoMap', 'emissiveMap']) {
              const tex = mat[mapKey];
              if (!tex) continue;
              if (!tex.userData) tex.userData = {};
              tex.userData.shared = true;
            }
          }
        }
        slots.push(obj.name || obj.parent?.name || 'mesh');
      });

      const result = {
        model: norm,
        size: { x: finalSize.x, y: finalSize.y, z: finalSize.z },
        animations: gltf.animations || [],
        slots,
        bakeTex,
      };
      resolvedCache.set(cacheKey, result);
      return result;
    } catch (err) {
      templateCache.delete(cacheKey);
      resolvedCache.delete(cacheKey);
      console.warn(`[blender-models] 加载 Blender 模型失败: ${url}`, err);
      return null;
    }
  })();

  templateCache.set(cacheKey, task);
  return task;
}

/**
 * 同步读取已解析的 Blender 模型模板并克隆实例；未预载/未解析完成时返回 null。
 * 用于已预载校区包在 buildEnvironment() 中零闪烁同步挂载。
 */
export function getCachedBlenderModelSync(category, key) {
  const spec = BLENDER_MODEL_MANIFEST[category]?.[key];
  if (!spec) return null;
  const tpl = resolvedCache.get(buildTemplateCacheKey(spec.url, spec));
  if (!tpl || !tpl.model) return null;
  const group = tpl.model.clone(true);
  group.userData.blenderAssetKey = category + '/' + key;
  return { group, size: tpl.size, animations: tpl.animations };
}

/** 同步读取已预载 Blender 模型配套的 Cycles 烘焙贴图（无烘焙图或未预载时返回 null）。 */
export function getCachedBlenderBakeTextureSync(category, key) {
  const spec = BLENDER_MODEL_MANIFEST[category]?.[key];
  if (!spec) return null;
  const tpl = resolvedCache.get(buildTemplateCacheKey(spec.url, spec));
  return tpl?.bakeTex || null;
}

/** 已烘焙顶点色合并几何体缓存：key 为 `${category}/${key}`。 */
const mergedGeoCache = new Map();

/** 已烘焙子网格合并几何体缓存：key 为 `${category}/${key}::${meshName || '*'}`。 */
const submeshGeoCache = new Map();

function bakeBlenderPartGeometry(srcGeo, start, count, matrixWorld, color) {
  const posAttr = srcGeo.attributes.position;
  if (!posAttr) return null;
  const normalAttr = srcGeo.attributes.normal;
  const indexAttr = srcGeo.index;
  const total = indexAttr ? indexAttr.count : posAttr.count;
  const begin = Math.max(0, start | 0);
  const end = count === Infinity ? total : Math.min(total, begin + (count | 0));
  const vertexCount = Math.floor((end - begin) / 3) * 3;
  if (vertexCount <= 0) return null;

  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrixWorld);
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i < vertexCount; i += 1) {
    const srcIndex = indexAttr ? indexAttr.getX(begin + i) : begin + i;
    v.fromBufferAttribute(posAttr, srcIndex).applyMatrix4(matrixWorld);
    positions[i * 3] = v.x;
    positions[i * 3 + 1] = v.y;
    positions[i * 3 + 2] = v.z;
    if (normalAttr) {
      n.fromBufferAttribute(normalAttr, srcIndex).applyMatrix3(normalMatrix).normalize();
    } else {
      n.set(0, 1, 0);
    }
    normals[i * 3] = n.x;
    normals[i * 3 + 1] = n.y;
    normals[i * 3 + 2] = n.z;
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * 将已预载的 Blender 模型烘焙为带顶点色的单一非索引 BufferGeometry（供 InstancedMesh 合批复用）。
 * 仅保留 position/normal/color 属性；多材质 groups 按材质索引分别烘焙材质颜色。
 * 模板未解析或烘焙失败时返回 null，由调用方回退程序化几何体。
 */
export function getMergedBlenderColorGeometrySync(category, key) {
  const cacheKey = `${category}/${key}`;
  if (mergedGeoCache.has(cacheKey)) return mergedGeoCache.get(cacheKey);
  try {
    const res = getCachedBlenderModelSync(category, key);
    if (!res) return null;
    res.group.updateMatrixWorld(true);
    const parts = [];
    const white = new THREE.Color(1, 1, 1);
    res.group.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry) return;
      const srcGeo = obj.geometry;
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      const hasGroups = Array.isArray(srcGeo.groups) && srcGeo.groups.length > 0;
      if (hasGroups) {
        for (const grp of srcGeo.groups) {
          const mat = materials[grp.materialIndex] || materials[0];
          const color = mat && mat.color ? mat.color : white;
          const part = bakeBlenderPartGeometry(srcGeo, grp.start, grp.count, obj.matrixWorld, color);
          if (part) parts.push(part);
        }
      } else {
        const mat = materials[0];
        const color = mat && mat.color ? mat.color : white;
        const part = bakeBlenderPartGeometry(srcGeo, 0, Infinity, obj.matrixWorld, color);
        if (part) parts.push(part);
      }
    });
    if (parts.length === 0) return null;
    const merged = mergeGeometries(parts, false);
    for (const part of parts) part.dispose();
    if (!merged) return null;
    merged.userData.shared = true;
    mergedGeoCache.set(cacheKey, merged);
    return merged;
  } catch (err) {
    console.warn(`[blender-models] 合并 Blender 顶点色几何体失败: ${category}/${key}`, err);
    return null;
  }
}

/**
 * 将已预载 Blender 模型中的单个子网格（或全部网格）烘焙为干净的非索引 Float32Array 几何体。
 * 支持 quantized（Int16/Uint8）Meshopt 属性，烘焙后统一为 Float32；仅当所有命中网格含 uv 时才保留 uv。
 * 缓存并按需返回合并结果；模板未解析或烘焙失败时返回 null。
 */
export function getCachedBlenderSubmeshGeometrySync(category, key, meshName = null) {
  const cacheKey = `${category}/${key}::${meshName || '*'}`;
  if (submeshGeoCache.has(cacheKey)) return submeshGeoCache.get(cacheKey);
  try {
    const res = getCachedBlenderModelSync(category, key);
    if (!res) return null;
    res.group.updateMatrixWorld(true);

    const matched = [];
    res.group.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry) return;
      if (meshName) {
        const hit =
          obj.name === meshName ||
          obj.name.startsWith(`${meshName}.`) ||
          obj.parent?.name === meshName;
        if (!hit) return;
      }
      matched.push(obj);
    });
    if (matched.length === 0) return null;

    const keepUv = matched.every((obj) => Boolean(obj.geometry.attributes.uv));
    const keepUv1 = matched.every((obj) => Boolean(obj.geometry.attributes.uv1));
    const keepColor = matched.every((obj) => Boolean(obj.geometry.attributes.color));
    const parts = [];
    const v = new THREE.Vector3();
    const n = new THREE.Vector3();
    const uv = new THREE.Vector2();
    const tmpCol = new THREE.Color();

    for (const obj of matched) {
      const srcGeo = obj.geometry;
      const posAttr = srcGeo.attributes.position;
      if (!posAttr) continue;
      const normalAttr = srcGeo.attributes.normal;
      const uvAttr = keepUv ? srcGeo.attributes.uv : null;
      const uv1Attr = keepUv1 ? srcGeo.attributes.uv1 : null;
      const colorAttr = keepColor ? srcGeo.attributes.color : null;
      const indexAttr = srcGeo.index;
      const vertexCount = indexAttr ? indexAttr.count : posAttr.count;
      if (vertexCount <= 0) continue;

      const positions = new Float32Array(vertexCount * 3);
      const normals = new Float32Array(vertexCount * 3);
      const uvs = keepUv ? new Float32Array(vertexCount * 2) : null;
      const uv1s = keepUv1 ? new Float32Array(vertexCount * 2) : null;
      const colors = keepColor ? new Float32Array(vertexCount * 3) : null;
      const normalMatrix = new THREE.Matrix3().getNormalMatrix(obj.matrixWorld);

      for (let i = 0; i < vertexCount; i += 1) {
        const srcIndex = indexAttr ? indexAttr.getX(i) : i;
        v.fromBufferAttribute(posAttr, srcIndex).applyMatrix4(obj.matrixWorld);
        positions[i * 3] = v.x;
        positions[i * 3 + 1] = v.y;
        positions[i * 3 + 2] = v.z;
        if (normalAttr) {
          n.fromBufferAttribute(normalAttr, srcIndex).applyMatrix3(normalMatrix).normalize();
        } else {
          n.set(0, 1, 0);
        }
        normals[i * 3] = n.x;
        normals[i * 3 + 1] = n.y;
        normals[i * 3 + 2] = n.z;
        if (uvAttr) {
          uv.fromBufferAttribute(uvAttr, srcIndex);
          uvs[i * 2] = uv.x;
          uvs[i * 2 + 1] = uv.y;
        }
        if (uv1Attr) {
          uv.fromBufferAttribute(uv1Attr, srcIndex);
          uv1s[i * 2] = uv.x;
          uv1s[i * 2 + 1] = uv.y;
        }
        if (colorAttr) {
          tmpCol.fromBufferAttribute(colorAttr, srcIndex);
          colors[i * 3] = tmpCol.r;
          colors[i * 3 + 1] = tmpCol.g;
          colors[i * 3 + 2] = tmpCol.b;
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      if (uvs) geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      if (uv1s) geo.setAttribute('uv1', new THREE.BufferAttribute(uv1s, 2));
      if (colors) geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      parts.push(geo);
    }
    if (parts.length === 0) return null;

    const merged = mergeGeometries(parts, false);
    for (const part of parts) part.dispose();
    if (!merged) return null;
    merged.userData.shared = true;
    submeshGeoCache.set(cacheKey, merged);
    return merged;
  } catch (err) {
    console.warn(`[blender-models] 合并 Blender 子网格几何体失败: ${cacheKey}`, err);
    return null;
  }
}

/**
 * 实例化清单中的模型。未登记时立即返回 null（零网络请求）。
 * 实例克隆共享几何体/材质引用，不重复占用 GPU 资源。
 */
export async function instantiateBlenderModel(category, key, opts = {}) {
  const spec = BLENDER_MODEL_MANIFEST[category]?.[key];
  if (!spec) return null;

  const tpl = await loadBlenderModelTemplate(spec.url, { ...spec, ...opts });
  if (!tpl || !tpl.model) return null;

  const group = tpl.model.clone(true);
  group.userData.blenderAssetKey = category + '/' + key;
  return { group, size: tpl.size, animations: tpl.animations };
}

/**
 * 预加载适用某校区的全部登记模型：
 * 条件为 !spec.campus || spec.campus === 'all' || spec.campus === campusId。
 * 单项失败静默忽略，返回成功加载（非 null）的模板数量。
 */
export async function preloadCampusBlenderPack(campusId) {
  const tasks = [];

  for (const category of Object.keys(BLENDER_MODEL_MANIFEST)) {
    const bucket = BLENDER_MODEL_MANIFEST[category];
    if (!bucket) continue;
    for (const key of Object.keys(bucket)) {
      const spec = bucket[key];
      if (!spec || !spec.url) continue;
      if (spec.campus && spec.campus !== 'all') {
        const allowed = Array.isArray(spec.campus)
          ? spec.campus.includes(campusId)
          : spec.campus === campusId;
        if (!allowed) continue;
      }
      tasks.push(loadBlenderModelTemplate(spec.url, { ...spec }));
    }
  }

  if (tasks.length === 0) return 0;

  const results = await Promise.allSettled(tasks);
  let loaded = 0;
  for (const r of results) {
    if (r.status === 'fulfilled' && r.value) loaded += 1;
  }
  return loaded;
}
