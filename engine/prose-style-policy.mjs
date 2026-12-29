import stock from '../presets/Tisya-Matrix.json' with {type:'json'};
import {digest} from './common.mjs';

// W15: only exact, whole known stock prompts are projected for this request.
// The bounded digests cover the imported predecessor and returned packet, plus
// the three previously supported stock variants. Any authored byte change stays
// untouched. compilePrompts excludes explicit config.prompts before this call.
export const PROSE_STYLE_REVISIONS=Object.freeze([
  {
    "identifier": "tisya_new_chat",
    "legacyDigests": [
      "65efef703e60930e5338e00591a9451f4067bc243e3d6d04d90b85df965242d9",
      "997551a0674697d8fd752593c6f9923e9858d4e54bd435764e541815c4d57186"
    ]
  },
  {
    "identifier": "tisya_layer_authority",
    "legacyDigests": [
      "1acf0c9be266fbe9618324a0bca81706a4b45d6d79386de4995e009e04fb38a7",
      "d58df37b638ebf228ab72eb4edfb3cd5bdf159d0d75456123d24911789305492",
      "5bdc86e6ff043defe01b895598b1b77bacaf1c9e4a024b6ffb15ba6766a39c6a"
    ]
  },
  {
    "identifier": "main",
    "legacyDigests": [
      "66621f364c176c6a82596a05a4ae5ffc045c46889eb7bc805a39698a9f261348",
      "0940d353d757a000f84bf560d6a9bcb927f3db4e60f8a07d64ce2c9cece39893",
      "0f344ceb6d3d2ea69b67561604d090a87bda415f663d2867f7283a5424eae273",
      "61725e450b6398e936608f1488e6ccf218c80593730a9a14e95c52930da42829"
    ]
  },
  {
    "identifier": "nsfw",
    "legacyDigests": [
      "431dd60fcaf56a94152b04d5a4eba8cf7563f6e00359d07050a5e139129bc703",
      "117f13c1ef1048e5010688d38808e128da00290d10db7ec9ffe114d7f67419dd"
    ]
  },
  {
    "identifier": "tisya_identity_attestation",
    "legacyDigests": [
      "1798de553bfa0ce46e120cb004f999c2077388dab9449adfca019eeb5053228e",
      "6d41224bfca79903cec85b250b52cc25382f3978945689f2323609d2fad2080e"
    ]
  },
  {
    "identifier": "tisya_user_relation",
    "legacyDigests": [
      "34e5b60628817907986503dec2bf6363d7f64f581cf17ba656a336764a61f162",
      "95bfba4a0793226cb6dfb5a1f6390315a1ab4ce66bef13d3d2cb503e1961807c"
    ]
  },
  {
    "identifier": "tisya_scene_anchor",
    "legacyDigests": [
      "6ca3a27a14eb06e0929151b0cc7e185225529637e93df136e3f1b02e31d1b513",
      "e49924cd31c7a3f75cda37669d4297070aba6d7744fd8b4f51106a953c922210"
    ]
  },
  {
    "identifier": "tisya_task_start",
    "legacyDigests": [
      "557149191b467d9a39690de1f101246ad68bbdeef7141c619980e474537dc05c",
      "bee530323aa71621cb5d2b15e2f803065e094637d0c3a431408721378fb2b93e",
      "8163170d302b2e1654b08ce0c6de2631bb9be35870e46fd6a205183cc4cbcfa5",
      "e6583c71b2fd6499d3adbd0669ed127ea5fbae9f595d910b5221ce48dad6bddc"
    ]
  },
  {
    "identifier": "tisya_pref_narrative",
    "legacyDigests": [
      "30e77834411fa11ca6b475d53f66e8a16c9084413be354bd087d359af95d84bd",
      "fafdfc72fba7ed2979c2bc4f3d9e0de9cb7c7f035da36115539aac0f12554c4c",
      "f7fc997c08534b020f8e12d047d52a86a15e074f89b4e1ff665d5c6146cf4a46",
      "3c392365b90a355773f23d42863e3966adfad3dd98068a96fa816995853b1033"
    ]
  },
  {
    "identifier": "tisya_pref_style",
    "legacyDigests": [
      "9ecac866a17857c2e0c8cd6da3bb6aa24d6c02b6cc642f0050d448201af86fbc",
      "8b8117a6b5f4ee5b82d49c2373808c5297386e3597704d0639f67b7f07df800a",
      "a8a9bf067c82a157fe66692ea8794fecda764fe5d56463ba4211b284c0343e89",
      "8af853ec4f41d84d1fa4ca23ac34f6de7ddbc204c0451a64cbd59791c8c7286b"
    ]
  },
  {
    "identifier": "tisya_material_style_card",
    "legacyDigests": [
      "d802befd25a1faf8a4e0cd1731d655f3b6789e7e97cc3876da3f5d94aa2f85fa",
      "5b756426a80d3802903d847c97780363fdd3f07a879a02145eb09ab5d9befd75",
      "e6c3dff43b1468c29312d69bdd290eb187f7ec9d74db3cc006b1e30b781bd44a"
    ]
  },
  {
    "identifier": "tisya_pref_lexical_ban",
    "legacyDigests": [
      "22dea0a604a31e558b79c51c48d9eba98c22af50b3acb5854c12482d80191017",
      "81c5c692103c5366a304d35e85c3ff7043e19d38e0d2b0dc64c0745b790a27a2",
      "7360222c024bbb8758fd8a9e6080952d09b7b8e39a7f5b6daa6652a071c57810",
      "6a096c2091009694c1776ebd6d3cec44f76aee2b0ea0163c3159a2cd95742314"
    ]
  },
  {
    "identifier": "tisya_pref_plot",
    "legacyDigests": [
      "40385e715bae1922e9be1502f62d5cedbc4f9aed3daa96323304f6ee1ebb9e62",
      "216d611958673d0b54a2848c9c2675a191297ff225d11678cae312f8cbdf4c6f",
      "0a4eb4fe13931b6b0bc398bc8f1faabb3c9572d5f41872a2dd1234613d1fa63e",
      "7e6983f0a5146eb56398ef8193f317a85aab96d4b7d36239988e163e2c5f86c1"
    ]
  },
  {
    "identifier": "tisya_pref_portrayal",
    "legacyDigests": [
      "cae13ab79af7faac19ac809276c55e11d15b1a68d3189ade22793731c9db32f6",
      "fed9a2327d353041baeddb1af4744131e2de83d8b9a7c819cfe04544db51ce46",
      "6cb74ab4d9167f8cd735667d63ab68f522749277b411f9f1f0a33564d4ccd5e8"
    ]
  },
  {
    "identifier": "tisya_kb_techniques",
    "legacyDigests": [
      "a7a38bc98548aeef02f1fe15c64636e406380b1eeaede977ab7a9ea66d0053d5",
      "9f1f9ddbeaaae38993c217ac25050fee4d2b7bae81b32f6c18059f8562762370",
      "a32012b7ef5f970d52f432f63a8664e303497c883142daa8fadc7d37cbebe8ee",
      "2d5bf8fcf443af337bff962630ee867149065206773fd8fed2f9625af44bf572"
    ]
  },
  {
    "identifier": "tisya_material_boundary_open",
    "legacyDigests": [
      "61cf2d1d70a1b18bf80c3dc1a48c52ace9bda6e268dab15d8901cb1d38ed246b",
      "da623d26e8b6d8a5e2da3b106dd96bdaccb13b0aa4dfdc68f3d688400bbb27b5"
    ]
  },
  {
    "identifier": "tisya_material_boundary_close",
    "legacyDigests": [
      "a28ce7c2772c55d9aec0ef484493c868bdf2bb6a4e49c574131b4b95d5f27a95",
      "6cdbfd7c9881b8f44be70d23dd63001252f4026741b03c097ac5bde1f424a5ca"
    ]
  },
  {
    "identifier": "tisya_history_open",
    "legacyDigests": [
      "0c3a9b76d505f261590f3171e7bfeb64f9b87cf807d4f6140beae9509382f596",
      "f0ed1223ecd98c247a05fb072c2aa6741c5522e1a5095093d640ceda63aa5546"
    ]
  },
  {
    "identifier": "tisya_calibrate",
    "legacyDigests": [
      "5b143c9e4df82e511416cf5c9eb128cef2d77ba74407b0f4093f72fbb1dac3b7",
      "a0a688e2537c63c64c2c6beef98ea9503331f61b04428dd7553be33511ba3cad"
    ]
  },
  {
    "identifier": "tisya_session_reset",
    "legacyDigests": [
      "67c4d30aa9bfa6b451c184698479278724bac00bbc4e4678d2443f4f9d2ae8d2",
      "9152d2c9e5f22766c1c87ea7a162823ea712e403e68d6908e47826e95b2bb4d1",
      "f6bc2820a3511eaea74ea6e50dfbb801b37936cc0b08966f37bf25699a3e0029"
    ]
  },
  {
    "identifier": "tisya_creative_guide",
    "legacyDigests": [
      "613e2d81678ad7d0bd2b646667cbf7f210988b91011f55b524ec4595405dfcbe",
      "ce8e91e3b581a399957f5188ffb681b8c32b34da3ef1aa39d9831c61c94a197e",
      "f5dbb69567c168f106479efb723b7a88f742cebce8d1e3868638dd6640ec3fc7"
    ]
  },
  {
    "identifier": "tisya_registry",
    "legacyDigests": [
      "0f91d74b12eddf7044b521b786a463c4d7aa3629bd9675c91b39fb3add24d086",
      "49861ed94656c3187dfd40a46c3a2bedee38712f084c66d7bf66548deba7b401",
      "a4c0d2dd1223542ed1d7f89b8a4ad16cd832860ccf4e24e8c358b1ab4d7127cb",
      "92bd8b3b7c758feaefe56ef347dadc5a8845f94c9fc5d304f6828eff87341e3d",
      "61002b229073851011e7356168ff21c08f19f274a64ff36fdd761031b995b370",
      "8956cc53ef97a8a364ea9c548bb2cd16db75950953b85c942c609a080321e429"
    ]
  },
  {
    "identifier": "tisya_flow_gate",
    "legacyDigests": [
      "ca9b616620368c9acdfcb1f19b23c76f6836169bc0e5760a3b199f956735ef6d",
      "e05841ca48992e8fba9c6fc1c3eca1b066b0a6c57e31b44203d74fafdcff37c5"
    ]
  },
  {
    "identifier": "tisya_think_commit",
    "legacyDigests": [
      "64a550997a486151b05b1e1ffd026cded269d2507b49e9caa6e142eddb8c3de5",
      "41c71d0e01d2078d209a3ed1aa88fc802f88eacc112040b0b087e6c092c1bc5d"
    ]
  },
  {
    "identifier": "tisya_prepare_trigger",
    "legacyDigests": [
      "e145a467ce3a6f66066a7df1f29fcb8debce05ebde8a8b67410c0030cd81c541",
      "ce28c6423e091544aacde789d3765afa7ecc40c3d064a513b1cca2b37d6694ef"
    ]
  },
  {"identifier":"tisya_new_chat","legacyDigests":["1ad71f6e60164ffa11e6020a43e663346ee8b6fba7cb08cb426bbba82817c04a"]},
  {"identifier":"tisya_layer_authority","legacyDigests":["ad46b3b7ece3d0a83eda97ac0ea09ce16bd8e4109e646828cc143339dc23b198"]},
  {"identifier":"main","legacyDigests":["f60ae2ed9a69007b2e612a1fedf733e7465d8093eedc94836cb7bddb6dbfc2e1"]},
  {"identifier":"nsfw","legacyDigests":["491cf2a404015dc3d9a4f8da4035faba3548b7ef379ad28d442e150659fd922e"]},
  {"identifier":"tisya_identity_attestation","legacyDigests":["d7ab476b833bdd783f6f47cc12d29b796e4397680fb282de7526dae7923c1091"]},
  {"identifier":"tisya_user_relation","legacyDigests":["dbba1bcdc472e8db0a9066d443d5fa75a9cc5775709590be7bf7b6bc37e6a8ff"]},
  {"identifier":"tisya_contractor_wish","legacyDigests":["31377038459cde3f918f31bc40d4e7724e137531135f3549754dce76c92027b5"]},
  {"identifier":"tisya_scene_anchor","legacyDigests":["1ff9f919653865209328c1c30ab33c6b0eeb4d0af4d7fb44788286a729a1217b"]},
  {"identifier":"tisya_task_start","legacyDigests":["1edc91cb961fad9e415f94d954c214fb9570dd3dbc4ae83684ab1ef20b223065"]},
  {"identifier":"tisya_pref_narrative","legacyDigests":["99e8792f272525f5a94b269802fde7c4ee0c9cd97a55396c56c06957f4fbb661"]},
  {"identifier":"tisya_pref_style","legacyDigests":["34453886095220e90e1dc5dd4f88d0be3ff003f168ac19352aee5b9886630176"]},
  {"identifier":"tisya_pref_lexical_ban","legacyDigests":["3555ac66352974ef698fbb30fce62c5f19930534e30a08f0d44f6272efc3bbc1"]},
  {"identifier":"tisya_pref_plot","legacyDigests":["d87faf605b5abcbd8ace7b4d41878982e1b0f68094bd2d600caba751084a1823"]},
  {"identifier":"tisya_pref_portrayal","legacyDigests":["2ec8a09ec17a292e4aa354467953a5686384f1dcc05a0efd783c03662dbd3c97"]},
  {"identifier":"tisya_kb_techniques","legacyDigests":["81f21ebb2108d110c2b66c257f357152b094094785c10e5b94d9471bc4911aa1"]},
  {"identifier":"tisya_material_boundary_open","legacyDigests":["b2d428fb26b7098e06cc53baab166dc251f9d6355b0f8ce2cfa3d7bfc82ff860"]},
  {"identifier":"tisya_selected_resources","legacyDigests":["0328e5fb7ae91e7339da47b21eea6d6d7a9a33f19e34616dc2d54e9de7c5fe36"]},
  {"identifier":"tisya_history_close","legacyDigests":["45d4d60e3f68daf94432cf65d0ffe3a7aaf55bd2af44053e5cccf2834376603e"]},
  {"identifier":"tisya_calibrate","legacyDigests":["7fafd66786b2304cd8309b4a16faf6e2a065e632cb1bd5337d342219dec36643"]},
  {"identifier":"tisya_session_reset","legacyDigests":["f26667ff62fb3b10a7e9d5f489c839138fa37581e8a8d8cde15cc314c06ccbbf"]},
  {"identifier":"tisya_creative_guide","legacyDigests":["6eac6c28a6308f962474603a0668060863bea518063ba6ebcfda5ff9f5917c1d"]},
  {"identifier":"tisya_registry","legacyDigests":["98d3e7424c8bb2984b12a321322f94dc1aabfba36a9ccc2bb64c42d70799f0e5"]},
  {"identifier":"tisya_flow_gate","legacyDigests":["6486a252353727e472baa7d1ec8f01a7c29f008a20ea57de8e342e261f77a561"]},
  {"identifier":"tisya_think_commit","legacyDigests":["b9de5f3d9972998192add15269298b9900d0d3ac068299f24f58099acf9dc761"]},
  {"identifier":"tisya_prepare_trigger","legacyDigests":["ba86285fbdc477a8bf195cc7ae6cb8f59310c2a44fd809f5f42ea57ee6c1ed17"]},
  {"identifier":"tisya_delivery_warning","legacyDigests":["ecf68ae0459e5ba5b19ea521933041e8ff208d348ee28fd33dd8d127ef78bcfd"]},
  {"identifier":"tisya_delivery_warning","legacyDigests":["cda4a0ecd11a43827349c4514e9531613e9dca8d0f2b1f367b56b22c131860ff"]},
  {"identifier":"tisya_new_chat","legacyDigests":["cc1e29cf749be757a2572191e5e43c37d3a3c50fcd79c5c18ac3321fae535f7c"]},
  {"identifier":"tisya_layer_authority","legacyDigests":["6c33795789619cba69f5e513d6cfc8ddac77087668d133a22cbf87f56bffdd2c"]},
  {"identifier":"main","legacyDigests":["664c2cf3910778a23c0eae20e2f3b34246c8d7e5a7d196cd111bfb2ba47d0aca"]},
  {"identifier":"nsfw","legacyDigests":["992cfe8d03ee06678d5ff8b54fdb0efe13b268e0da335388eaeb7502010fdd21"]},
  {"identifier":"tisya_identity_attestation","legacyDigests":["55b23daa93bbaca4a9dfdc88b978984a1d494e84d45290a40c9bf59ed5bd89a2"]},
  {"identifier":"tisya_user_relation","legacyDigests":["91d5f05d0f092c38d07581cf7d189f21433edfe57e1b440ab89957a18db78b89"]},
  {"identifier":"tisya_contractor_wish","legacyDigests":["b84be39479ca5e45549739b363b7b67adf8bebab625f4f3a9ed9546c04d7578a"]},
  {"identifier":"tisya_scene_anchor","legacyDigests":["6c355fdbe60d9aa153701944e80101ba1d69613a77680139bad21f0a43b853ed"]},
  {"identifier":"tisya_task_start","legacyDigests":["3a6f3048d98c31be2f32494c92bef706e0a611c289b1ee490c96cdc36ec45e21"]},
  {"identifier":"tisya_pref_narrative","legacyDigests":["b24844851bdf0d0b57fa71eaaee8fbf1a22e53b8aad62376af45f393b7472eec"]},
  {"identifier":"tisya_pref_style","legacyDigests":["a402983f0d82604d85be84742d9e6999344c8d35476d74f1b6a6254a215be200"]},
  {"identifier":"tisya_material_style_card","legacyDigests":["92b07b738874db61265e2eef25c6f91420f74eaad24e65261f88852dffee66e3"]},
  {"identifier":"tisya_pref_lexical_ban","legacyDigests":["8743261ad7981a44753f51cc53ffb2c6b5e96deec3d2bdad431cbe3e4811eee0"]},
  {"identifier":"tisya_pref_plot","legacyDigests":["6a512f63054d9b4ee79b8ed4b15ff11da3b2daf5c6618ac7e6c804f9c8c33409"]},
  {"identifier":"tisya_pref_portrayal","legacyDigests":["7c1acea9e365dabf4409616ea1cb92f7da321cf3393729dcb8cec65cac14220c"]},
  {"identifier":"tisya_kb_techniques","legacyDigests":["0a9f38320654a6b6236c3e6b61fc7ac291345fe268ab703fffb0d3f9ee66da1b"]},
  {"identifier":"tisya_material_boundary_open","legacyDigests":["4a6a7add1bbccf70f4ed752529475c2aec052b403018eebb115cc3b8f3f75c7f"]},
  {"identifier":"tisya_material_rule_material","legacyDigests":["c5105d02d153def0c0d3a0d53dd066a95e578916ac0bb2fe649bb80bc2d27256"]},
  {"identifier":"worldInfoBefore","legacyDigests":["e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"]},
  {"identifier":"tisya_material_world_context","legacyDigests":["1033392c4987d20e8a2319cbb7a22afee4673b024b54055b406094b6d1cbf2d7"]},
  {"identifier":"tisya_material_faction_context","legacyDigests":["e256e4674ba2e4c4820aed3ced940d48c8a169573cd96bf29cad8e692d9ab2ad"]},
  {"identifier":"tisya_material_asset_context","legacyDigests":["ed4e50eeafabaad03dd311febb62441e997f1a9178eed027d52a16c6222d6431"]},
  {"identifier":"tisya_material_location_context","legacyDigests":["def338cac44c7091a04c28a3582f3ad15cb6ea663a1e75456ab80438dc0655cb"]},
  {"identifier":"tisya_material_current_state","legacyDigests":["c70cd23d1b4a2393a523f43d15c8c391c68517e33437e53e12158c6827a6b32b"]},
  {"identifier":"tisya_material_offstage_state","legacyDigests":["dfbbd846814b2595739bb4a8b4423420dbdd6285a71dc0773c4b65125fc2824b"]},
  {"identifier":"tisya_material_pending_tasks","legacyDigests":["e4744267420fc8fb3eed4a887fc8a30de6d7d10ff47f974a03f9401a713a015e"]},
  {"identifier":"personaDescription","legacyDigests":["e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"]},
  {"identifier":"tisya_material_player_archive","legacyDigests":["9d65694a907f7ca3eb968833556c225c8ddf5dbc1c5a1d061608dd019aa1b013"]},
  {"identifier":"tisya_material_persona_extensions","legacyDigests":["8ffca3f6f7078a2c9dd45f303ee22df613bb9aaa8c30de0489b6728ecd7ad374"]},
  {"identifier":"charDescription","legacyDigests":["e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"]},
  {"identifier":"charPersonality","legacyDigests":["e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"]},
  {"identifier":"scenario","legacyDigests":["e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"]},
  {"identifier":"worldInfoAfter","legacyDigests":["e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"]},
  {"identifier":"dialogueExamples","legacyDigests":["e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"]},
  {"identifier":"tisya_material_card_extensions","legacyDigests":["b7ff9bcd8fba08d8228c94841ce0ad893cbb55141640792cce261b6071532f46"]},
  {"identifier":"tisya_material_cardflow","legacyDigests":["372ef2c067b650b88cffb7521d2b9caa70ebcb036dffde401f88fa384abb369c"]},
  {"identifier":"tisya_material_display_material","legacyDigests":["594066aa43c33e3d6b50b9f32097ebd5c4e2d6361c14c270339ed28434fda1d1"]},
  {"identifier":"tisya_material_cast_registry","legacyDigests":["521dcf308a996a9cd8a86dd89a460afab9998251fdb091c26f703399b320bfe3"]},
  {"identifier":"tisya_material_focus_entities","legacyDigests":["0db82a4757fe4f90ee51aa821f90cd542fa11c8779ffdbffe470680b18a35e8c"]},
  {"identifier":"tisya_material_present_entities","legacyDigests":["e54c433aba63ed5701ac5fa6ce9a01ff9e74a658d6b0c3969ae67eb4a88248ad"]},
  {"identifier":"tisya_material_character_archives","legacyDigests":["3ef04183d061a0274d50893da8f162914016f128b8d13bb2d65269a6a5b19bc2"]},
  {"identifier":"tisya_material_habit_anchors","legacyDigests":["75101907482f51b74b9f3d4d878396e66cda491cb14c9e4c3536bc110953f273"]},
  {"identifier":"tisya_material_knowledge_material","legacyDigests":["21daae8a07d830b1e5eb498b7a8d9ca7c3897593581dd31ff1889d61a04eae0a"]},
  {"identifier":"tisya_material_secret_material","legacyDigests":["37d2647521b75a4f69f3d94266f954bc1c66211744a254be67d38e30126b021a"]},
  {"identifier":"tisya_material_memory_archive","legacyDigests":["c18600a2aebc919797cc01663e7ed32bbdc3aad9761353db2bd8b6e194d6272e"]},
  {"identifier":"tisya_material_memory_summary","legacyDigests":["30cf541c06bf2dc578fd9475f436b734eaf0c17f1542e1cded85cee852a1128b"]},
  {"identifier":"tisya_material_memory_excerpt","legacyDigests":["867179a513e937e18b92de4f3dfd84af467a1a9af4da2ef1c22e160718484763"]},
  {"identifier":"tisya_material_event_context","legacyDigests":["578e999a31a928bc971f89c934cb8ff094bef568cdac65a7c2c06530c1dc38d1"]},
  {"identifier":"tisya_material_cell_prompts","legacyDigests":["71ad684fb0434c91d687a06eb1f9659e223d3f6bff1a26a4efb1a65df5991599"]},
  {"identifier":"tisya_material_calculation_result","legacyDigests":["a433c62d8f3dd36b9149595ec07061bfc15fd89e59475a86059135713e6bc1c2"]},
  {"identifier":"tisya_material_task_analysis","legacyDigests":["5d8b89a9632ef294d5d44f516f266ca5c758b838da47979ecbe23ddd724cf0ac"]},
  {"identifier":"tisya_material_external_evidence","legacyDigests":["3751e5fb821a87c52f46bbc66e972f78a429aa82c75962ff11ecd043e8d8add7"]},
  {"identifier":"tisya_material_task_material","legacyDigests":["823a2a17451a381bc1a53f4a7da5c83e096b17aa23197f4d7fbd03f9e3bb7e1e"]},
  {"identifier":"tisya_material_tool_prompt","legacyDigests":["3a57bc52f346682fccb17f8c5cace52a6ed181c527e931d6a00ac2cb7869be8d"]},
  {"identifier":"tisya_material_tool_calls","legacyDigests":["0bc9309ef79297a3049dbaa4ab17d0c86a0b1e492ad06d07240c87bf1d39acae"]},
  {"identifier":"tisya_material_tool_result","legacyDigests":["e4bcf562a7d1af57744b6e859a8aced13067638a39a066b0e165e351724220b8"]},
  {"identifier":"tisya_selected_resources","legacyDigests":["e0b3a22bce8f1d96e2a6fdb18e04e5bfcee3b6427aa445922f54fb1621674c20"]},
  {"identifier":"tisya_material_boundary_close","legacyDigests":["912c1280016792bcbf351640c6f178c435b527fb6016d13d457b7930b9ea4b1a"]},
  {"identifier":"tisya_history_open","legacyDigests":["67d31ebd35fd2af98e6c053564b10bbbf89b2db4c59967a8361056353759887f"]},
  {"identifier":"chatHistory","legacyDigests":["e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"]},
  {"identifier":"tisya_history_close","legacyDigests":["1e6c69eba14c8dac53f07dfb1638dfd83660e8fdb83dbbecb21f6ffe352a6570"]},
  {"identifier":"tisya_calibrate","legacyDigests":["efeebf3f05cb7a7b3c6ebac5d3e58bdfc299f00ba189a3c34682ad4f227cd139"]},
  {"identifier":"tisya_session_reset","legacyDigests":["fa782d93cb8f9fa42980da4a11cf5854b3f96ebe76a26152878508d4af9419fb"]},
  {"identifier":"tisya_creative_guide","legacyDigests":["5aeda5248bf456fe2f15f6c5b3b1ecb5581e411936ef4bbd24ae1f9411880113"]},
  {"identifier":"tisya_registry","legacyDigests":["5ad9ea6209eecf4de43c119580150bf7a03a1288f9d5c1f927ecd5b886030eba"]},
  {"identifier":"tisya_flow_gate","legacyDigests":["3c5ea05f13eaa4cca098da6f91448745d3fc00f1954619f52dc64b91a180cb3f"]},
  {"identifier":"tisya_think_commit","legacyDigests":["749ab92123217f982f05a018f0109b7b42b4972d7dbd6152443421d73d8a3447"]},
  {"identifier":"tisya_prepare_trigger","legacyDigests":["91e95a0ba0822cc4e20550d9f39b0ea87ad0389101ea1ab9725590e3b5b40e75"]},
  {"identifier":"jailbreak","legacyDigests":["e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"]},
  {"identifier":"tisya_delivery_warning","legacyDigests":["295c9ad56766594729090d419c1d7ccceeb8189e2d0a438df576b6d629295c73"]},
  {"identifier":"tisya_task_start","legacyDigests":["d669fde8e687f84e6a50cb9c6af0c1ebb0851858f29529da1bb68ab37f5598ad"]},
  {"identifier":"tisya_flow_gate","legacyDigests":["e22e76a7ca368408be5c2d61e087289974389d4cbcdb1ad8b8bdecc4f8247590e5"]},
  {"identifier":"tisya_history_close","legacyDigests":["e2adef490c9a338072fe39ce7ee592c453562cc1032e46635aaa0d43e57449b1"]},
  {"identifier":"tisya_task_start","legacyDigests":["d329c8f3090070159c3b19948def1e90a0c4832e7e2bf28ba49ad8c99bc3a639"]},
  {"identifier":"tisya_flow_gate","legacyDigests":["f2b714ec8477b8d255c6283c9178fa26ae642e7f9d44831f52899b39bdccb16e"]},
  {"identifier":"main","legacyDigests":["d1de578284b2a90f4e58134581009644ab4034e86b4feaa6af1001bb3012c424"]},
  {"identifier":"tisya_user_relation","legacyDigests":["f21d721073c627c2f67d7e359e0cc12f21e249c6ced27fb89c18c01772468beb"]},
  {"identifier":"tisya_task_start","legacyDigests":["b36a5975be0d946a55316fdb9ec0de61a44c5fd789f9320260aa8688f2942b34"]},
  {"identifier":"tisya_pref_narrative","legacyDigests":["c3eac0282a81a9304d42432860821e69743ba705777ff15a41139ebe0f8e8b44"]},
  {"identifier":"tisya_pref_style","legacyDigests":["b8ced5432db3f118c3f91e041f6416adfb6fbad8016b491800e223a3e9e8d594"]},
  {"identifier":"tisya_pref_lexical_ban","legacyDigests":["75f7d93bf3bb68c3abaac8bd3d93c002bf9b7d27c1e732aa4b6dcaf103b3ab79"]},
  {"identifier":"tisya_pref_plot","legacyDigests":["5648c352d2410b9af1657432a880a3f90d604f9809d537aeb9272553c82041c6"]},
  {"identifier":"tisya_pref_portrayal","legacyDigests":["f23f9f07fa029e42b124e0bcf00159ad0ad4761375d1fe2371fa3432f2199dcc"]},
  {"identifier":"tisya_registry","legacyDigests":["7c4976dd2dc032c5ce3484e439080399a0041b518bdd5123403c3c9320f74e31"]},
  {"identifier":"tisya_creative_guide","legacyDigests":["022c1d864fb47b8d0e42a314af781cdfd6a937f3a30b7baf7dfde7d0ed200967"]},
  {"identifier":"tisya_session_reset","legacyDigests":["d8b7df4d9c9275c518b19d3630053d6d443deb1570e4de1b80891e86f37669e6"]},
  {"identifier":"tisya_kb_techniques","legacyDigests":["92a7d7d7663a07eee57c21feda32f83357ce671ed2d9db4d73f1c9f4661e154f"]},
  {"identifier":"tisya_history_open","legacyDigests":["41542663bc69e209f33bc8dfef369d37cba233c1d8520ce1f4e44e23b7777a75"]},
  {"identifier":"tisya_creative_guide","legacyDigests":["7d0ef1d7982e4e83e0f9fdc4fa9e48ebbd3f0ee58d962da4009372b9838507da"]},
  {"identifier":"tisya_registry","legacyDigests":["0225e1e8b46d170a7541e726f88ba5ea4d452d45420c7e390a9afc56f21d2359"]},
  {"identifier":"tisya_think_commit","legacyDigests":["c68b9c411c563b74d2e7c814e9576b590304a91a67de8687cf00298824efce06"]},
  {"identifier":"tisya_prepare_trigger","legacyDigests":["4f53974dbddf40f39e7b808ac7be81e7ae424cfbb68ac336cf48de0db7d7e217"]},
  {"identifier":"tisya_delivery_warning","legacyDigests":["b984fe12c0dbf88484844201732595b11389b61dc596835a1eb61ad90d6f311c"]},
  {"identifier":"tisya_session_reset","legacyDigests":["863471ebb96df010a75bcddb7bd2fe09d69f4e53808db09f3a8ee5cfbc0d3be6"]},
  {"identifier":"tisya_material_boundary_open","legacyDigests":["068e0213ded77e16b03ceb3dc241d55d479f2a82af8486f9a99736e643a57180"]},
  {"identifier":"tisya_calibrate","legacyDigests":["7351d297a7f419fbba489d5d6fbd8a6dd467aeedb2aace21862d1af53e811433"]},
  {"identifier":"tisya_new_chat","legacyDigests":["fe1d7ea51492ce0faf1cecd768e2367b0b3c63de83a8978ed2ee57d6ca0efff0"]},
  {"identifier":"tisya_task_start","legacyDigests":["1487103769e36563c033e39cd1c1aef9bf406822c447bae4774fb2728c79f5fb"]},
  {"identifier":"tisya_flow_gate","legacyDigests":["273a9c427e077484053ae0a11d047542f20c240da06a3d95e0b0d44bec87e049"]},
  {"identifier":"tisya_kb_techniques","legacyDigests":["0eff95964b8beb5a4e56b5d8a17ca7d4cf346d8bf3fe2d581f3826ec4f98e3d9"]},
  {"identifier":"tisya_kb_techniques","legacyDigests":["fa2cecf1d3981f387cfb6d4f2e4eb3758f1b2bbfd6dbd71de95387d5be0726db"]},
  {"identifier":"tisya_pref_lexical_ban","legacyDigests":["05c9b45ee4b3c88f83d873e3da071afea467dc46f4c48a24d52e2d7a2afe4ac8"]},
  {"identifier":"tisya_layer_authority","legacyDigests":["403c282b8b87bdea503436095494af6e816e56d14bf57fe692880c9cde21eb81"]},
  {"identifier":"tisya_layer_authority","legacyDigests":["40543f0bd129d26134f405b098f87a4c7d28610b3e4b492e96f2af833b4affcd"]},
  {"identifier":"tisya_new_chat","legacyDigests":["d1f1056e555815d33984654d3dcd40e6f6607eb692cfe492112558e7d5202588"]},
  {"identifier":"tisya_creative_guide","legacyDigests":["63ae7cccfe3f409dcae9c891ca7ceefa04eb288affbdd8e01dbcb91891754255"]},
  {"identifier":"tisya_flow_gate","legacyDigests":["440867b49ee53d71237300886b5df59099ad65be2b922c2408a7797cf51f6b5c"]},
  {"identifier":"tisya_think_commit","legacyDigests":["96ae78fa33d322ced8e6e2ae8060984ccd9226c9ad603432f3e14654ad1007ba"]},
  {"identifier":"tisya_kb_techniques","legacyDigests":["c86d6a99eb2ad5ace4a9a0a03a7dd39eb12afae7e94441bb820ca92d816cd47e"]},
  {"identifier":"tisya_registry","legacyDigests":["0a8c2d0ce0dbba40263819cd7a3ab2c714fa4194f7ebaa1d9df854c8c58693fd"]},
  {"identifier":"tisya_pref_plot","legacyDigests":["12f6deec2ff13f62494ce0737b1e623fc33a33d24773ef7ba20648fa944d18df"]},
  {"identifier":"tisya_pref_lexical_ban","legacyDigests":["a53b16e2c5348af96d74e9bbe272e15c72156463d022e750206bfdc67a8db558"]},
  {"identifier":"tisya_selected_resources","legacyDigests":["1aea73beaacb0128a2f55132e4131a978ff68895f3b72d00bd98cc82ca3d8fe9"]},
  {"identifier":"tisya_prepare_trigger","legacyDigests":["fe974c1d0a91120b581f7c5a3e03e0a3c5a50203c6ebcd36c078abbe98db0f8e"]},
  {"identifier":"tisya_delivery_warning","legacyDigests":["66f73f6c18328ba5fb499b174ed4f762c4b8a6ba5896ef2738976ee6a4ab0c91"]},
  {"identifier":"tisya_kb_techniques","legacyDigests":["d7af65f1acb903ae75c35b3607147aa9d21ad053eb5d409b7bbd1bc3f76fc15b"]},
  {"identifier":"tisya_delivery_warning","legacyDigests":["be182b35d76584c8d63ed45138e8bf8b44729b8542f7c79c9f4a5f8c6c2c44c7"]},
  {"identifier":"tisya_kb_techniques","legacyDigests":["6ad6e4039480f6b57d08614743cb79dcb2e1d8a0d7419cfdcbaa0a9b221bc5da"]},
  {"identifier":"tisya_delivery_warning","legacyDigests":["b895c686d1a5e06c0b9da9aeea068a7ed850ad10db5b402f04df2d84644e2339"]},
  {"identifier":"tisya_layer_authority","legacyDigests":["7793b8cb8b6df531e599784337b58337369388a1e6427cc8c8b6ae0178766c15"]},
  {"identifier":"tisya_new_chat","legacyDigests":["acdf8b01b0cf132a0274b3d81e3f256614fe8e8f566cfd66dfd9a877d1a27f64"]},
  {"identifier":"tisya_task_start","legacyDigests":["b2c9a9fa5f136a552c26b850d650386f90a914a85f04126d93bd80244d13e21c"]},
  {"identifier":"tisya_session_reset","legacyDigests":["ff41e26335907ca66d088adc4b87c06ff27b77ee46ff82651af7a9202017d675"]},
  {"identifier":"tisya_calibrate","legacyDigests":["faf374af2e9044e1fa6b8a1bdd028446eb72af1bfdeeb85cdbe5fcbdba75d060"]},
  {"identifier":"main","legacyDigests":["74525e7c08fe5fdac8422f7a32c59c2d2b680c5a89bb308a2cb0d0a1ca131f19"]},
  {"identifier":"tisya_registry","legacyDigests":["7cd527d3a29c3111ab87e82e94e71d4c95227dc2f79bebcee9b41afa6819850f","c99a30e51bc7cc453efb4393576793a15cbf1b5f42833fa1f01f2e69a3074320","e5e09aa66877fcee8e5c96865e457f1e2cf0b28494bb30fe9b7700e30c26a935","db1c1d1aa943dc4663892ebcf824e1ff0d1c6f7a0fbdf7714382b9eb1ac420bc"]},
  {"identifier":"tisya_registry","legacyDigests":["202a41d266b30cea95ca69a35799d024bfcbf6b6c668f5673484a2e69e63dc07"]},
  {"identifier":"tisya_registry","legacyDigests":["514123787aaa45d5abe6808a311ac8951a6d7079f997c2618c5c2bfbaf166cc4","6610166a3dce2b7cc22d8f5d49b97e00ce1a3c56997d376b0a7c9d25a6f421ea"]},
  {"identifier":"tisya_creative_guide","legacyDigests":["64248b805c640099ccb07fcfa0296d0d45496119041740cf7e4a1ac5bb315198"]},
  {"identifier":"tisya_layer_authority","legacyDigests":["657799de8f3b52dfa64254d566aa4df8e1c6491ee3a85579a5e1b5096f90f700"]},
  {"identifier":"tisya_registry","legacyDigests":["05874df8b56b6cee21ff678e4b89216aa78a8840a88d0a5ae5fdcd2b4bcb993e","5c46d830414b63522258ed47784487a1d3857d1729b959dbfaee3c315fb57a33"]},
  {"identifier":"tisya_creative_guide","legacyDigests":["bcd602e15e6cc174591adb25ade326f1975753b521806e1215e04a8df14e46eb"]},
  {"identifier":"tisya_registry","legacyDigests":["47ee45563d71cffa8cd5a96d0294331e5a88daa7c9f4a45fa1ad4424ffefa249","a2fcb6f2d3035987788955abbfa28b2f546befc46aa4384fe21659a310e66414"]},
  {"identifier":"tisya_registry","legacyDigests":["83577b01e0535d74f7ae087f524bc0f0f35ad2f450d57e3963db0333ca0bc5a1","4504ca5cf02046a7d347cb12cef06a586fbefc6941d98dcd50c023b83b1aa46d"]},
  {"identifier":"tisya_registry","legacyDigests":["1dd9f19c5de57a85c3c8c23baa7c6eef7e5b9f81c0c8e00d299cb41a961999a8","7ccf9d24d28b892acb12735219bd1e5156bd29af89260715aa2aec1d9180a5d1"]},
  {"identifier":"tisya_registry","legacyDigests":["cfb3769f1c28b47966d5ae578a5c9cc950a9d501bcb2377e4f3194686cc0bb72","7b3fc996c63da21f6fa7d6c3be2715b8d9426b97de3ae6eed217200562d0435c"]},
  {"identifier":"tisya_registry","legacyDigests":["18563639d66af6bdc4f50a81a480c262bf9c2cabd4695bcd16d2dfcb1376af72","c5d4b4cda79457dd7984761d8146f1677b536a54e89401f377b24d71ff83e333"]},
  {"identifier":"tisya_registry","legacyDigests":["f38c6e8d6b7da55dd507be3c1e01fdac4aea3ec4823e8a6bc1788a12fe76fad3","d6b961cef455d3c853f5ce5714a747535f5cdebfbe9287c3d7903941fcaf5f21"]},
  {"identifier":"tisya_registry","legacyDigests":["2bca1fa0905cb2c434426bf49bf1945d6e778014db1fdaa1436836b182e0de57","ab78c0ea8b0c89f63e65e93cf5a6dadedae3466f524e6053d4b55e63be4335ae"]},
  {"identifier":"tisya_registry","legacyDigests":["5f967ebf00f8aca3d2fd02708922e33d7aa00550cffde14b663f4c4ba92c8c83","028ef58ae76d59ba02a2e33dbb0a22196253bd49608a4332739111c01b838176"]},
  {"identifier":"tisya_registry","legacyDigests":["cec6772588f629359220802d3a7c44aad5588cadde508a7383e0a133c0e27da7","fe37e0e04dac960e657585b112b93b366c7b1cf25da6bf7e70cceed2bfdd2cbb"]},
  // Exact pre-PERF-06 source and installed rows, including the compiled registry.
  {"identifier":"tisya_new_chat","legacyDigests":["5685ccc100316cf8dc7010aded6943975832b0ec075c75b6e251337e6ac0a3ef"]},
  {"identifier":"tisya_layer_authority","legacyDigests":["e7a878dd68346134b77de896eed0c05e3739208f7c423242b257710219a3bba2"]},
  {"identifier":"main","legacyDigests":["c0188092eb61ea7c5cd7c7149d4f08a1120658a0ebb6aafc9a692f577ddd6e7f"]},
  {"identifier":"tisya_identity_attestation","legacyDigests":["9c1448d56bc0dca1a9036030480e60a9f9cf3ab4b569f8228b434d7cd8bc5133"]},
  {"identifier":"tisya_user_relation","legacyDigests":["476d6f4408223900bc11f4a79de3da5e7cd77460660fc66368ddbf59018cdbac"]},
  {"identifier":"tisya_contractor_wish","legacyDigests":["c8a57a49910e19c68c50e91fbab03aa49dce6a90789bb15a9ac20064c29f4aaa"]},
  {"identifier":"tisya_scene_anchor","legacyDigests":["e08ee4b2e082b35777798223f3be498cd6da687676f2dda306cc3e349b1eeda4"]},
  {"identifier":"tisya_task_start","legacyDigests":["ef3ed5e639e0e430a570c136eace9e1db05ab5231f35c3aad5e0c728a5e9df21"]},
  {"identifier":"tisya_material_style_card","legacyDigests":["cf55dd67eff28fa24ec6eae04e6cba9a2017e30695902ce3e1c012f12b8bf700"]},
  {"identifier":"tisya_material_boundary_open","legacyDigests":["c93eb716a1ac1a0960bb0cbbf122fcbe13ca51ef3ba249d94543af4f2cd62d8e"]},
  {"identifier":"tisya_calibrate","legacyDigests":["884e3a6f93b18b2c626ab0d0416f722bacafb22f8738baac6a08c060a27357dd"]},
  {"identifier":"tisya_session_reset","legacyDigests":["b289801338054ba7618dd6046e506d1b80d5e19d51efa3301bbe1c1403d48166"]},
  {"identifier":"tisya_creative_guide","legacyDigests":["ecaeb46e8a6742cfec86abe539bb8b11ca7e4e0b5db19502955b8873674615f1"]},
  {"identifier":"tisya_registry","legacyDigests":["d041ea67de001bd84145982acf62fa50e35a3b54bfaa64dae0f5c033c7c80ce2","30ab956de6191f296c91be0b4d905214f098b169ff1b7c3279d30c401afada23","d19852cab8f24ca095bdbe0f3f51ee0e2ac4754af7c62f692cde69e0870df316"]},
  {"identifier":"tisya_flow_gate","legacyDigests":["ebed120353996abd76d7f2028489450de5a7eb0b90761432e1ae0a84926af0a4"]},
  {"identifier":"tisya_think_commit","legacyDigests":["713f82199a6a91a7aba1b26db608e2dc8aba621b6ad62cee43368c3c628491eb"]},
  {"identifier":"tisya_prepare_trigger","legacyDigests":["a1996e4a9303012cee63baec016d0ec75ba8fe73bf71273a01b1f21435cb4b63"]},
  {"identifier":"tisya_delivery_warning","legacyDigests":["be182b35d76584c8d63ed45138e8bf8b44729b8542f7c79c9f4a5f8c6c2c44c7"]},
  {"identifier":"tisya_registry","legacyDigests":["bc271126f5ca76c8d7d6eb86d5eee38e3f30d04fdf22f69ec1a399a79ed18c56"]},
  {"identifier":"tisya_registry","legacyDigests":["94211593f6c09f74b36d5cf336aac54683bfc60565f695b12d76cf1890295874"]},
  {"identifier":"tisya_delivery_warning","legacyDigests":["62473f15c86d1865aa3a992352ddc9d017abf553abc7a486fae8456d21a4e065"]},
  // Previous unedited Matrix flow gate. User changes are not replaced.
  {"identifier":"tisya_flow_gate","legacyDigests":["66b347ebaaeff947fe7006e619d0674731cdcd978622d83be5b45cd8db9b5e6c"]},
  // Last intact source and installed prompt rows before evidence became optional.
  {"identifier":"tisya_registry","legacyDigests":["faf5c3df975dd45c93bdfdb6db2cbc9c7b855ac8dd292b9378b71d9138b2d8f5","1e1b8c61bd58fe8f4df7528b6d241cfb1cfe0abc8542059c9426d324b069d15a"]},
  {"identifier":"tisya_flow_gate","legacyDigests":["41d11851a5be9118f5ffd916cec93a25e53ae745b45f3ba65d7ba64009a039f6"]},
].map(row=>Object.freeze({...row,legacyDigests:Object.freeze(row.legacyDigests)})));
const current=new Map(stock.prompts.map(row=>[row.identifier,row.content]));
const known=new Map();for(const row of PROSE_STYLE_REVISIONS){if(!known.has(row.identifier))known.set(row.identifier,new Set());for(const hash of row.legacyDigests)known.get(row.identifier).add(hash);}


export function resolveProseStyleText(identifier,text){
 if(typeof text!=='string'||!known.get(identifier)?.has(digest(text)))return text;
 return current.get(identifier)??text;
}
