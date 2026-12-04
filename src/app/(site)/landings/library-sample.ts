/**
 * Real entries of the element library (live in production since 27-11-2026),
 * copied from src/modules/element-library/data. Generated, do not edit by hand:
 * the texts are the reviewed ones the app shows.
 */
export type LibrarySampleEntry = {
  key: string;
  discipline: "GAF" | "GAM";
  apparatus: string;
  group: string;
  value: string;
  valueKind: "letter" | "points";
  code: string;
  name: string;
  shortName: string;
  description: string;
};

export const LIBRARY_SAMPLE: readonly LibrarySampleEntry[] = [
  {
    key: "vt_ro_bwd_tuck",
    discipline: "GAF",
    apparatus: "Salto",
    group: "Yurchenko: rondada y mortal atrás",
    value: "3,0",
    valueKind: "points",
    code: "4.10",
    name: "Rondada y flik-flak con mortal atrás agrupado",
    shortName: "Yurchenko",
    description:
      "La gimnasta entra de espaldas a la mesa tras la rondada en el trampolín y apoya las manos con un flik-flak. Al despegar recoge las rodillas al pecho en un mortal atrás y cae mirando hacia la mesa.",
  },
  {
    key: "vt_tsuk_bwd_tuck_tw360",
    discipline: "GAF",
    apparatus: "Salto",
    group: "Tsukahara: paloma con 1/4–1/2 giro y mortal atrás",
    value: "3,8",
    valueKind: "points",
    code: "3.12",
    name: "Paloma con giro (90–180°) a la mesa y mortal atrás agrupado con pirueta (360°)",
    shortName: "Kim (Tsukahara agrupado, pirueta)",
    description:
      "Entrada a la mesa con giro de un cuarto a media vuelta; al despegar, mortal atrás agrupado con una pirueta completa (360°). La gimnasta cae de cara a la mesa.",
  },
  {
    key: "ub_glide_kip_lb",
    discipline: "GAF",
    apparatus: "Paralelas asimétricas",
    group: "Entradas",
    value: "A",
    valueKind: "letter",
    code: "1.101",
    name: "Kippe con deslizamiento a la barra baja",
    shortName: "Kippe con deslizamiento",
    description:
      "Desde el suelo, de frente a la barra baja, la gimnasta hace un deslizamiento y una kippe hasta el apoyo facial. También cuenta con medio giro (180°) durante el deslizamiento.",
  },
  {
    key: "ub_stalder_bwd_handstand",
    discipline: "GAF",
    apparatus: "Paralelas asimétricas",
    group: "Stalder",
    value: "C",
    valueKind: "letter",
    code: "4.304",
    name: "Stalder atrás a la vertical",
    shortName: "Stalder atrás",
    description:
      "Vuelta completa alrededor de la barra, de vertical a vertical: un Stalder atrás en la misma barra. Cuenta igual con cambio de presa saltado al llegar a la vertical o con medio giro (180°) al subir.",
  },
  {
    key: "bb_mount_leap_to_arabesque",
    discipline: "GAF",
    apparatus: "Barra de equilibrio",
    group: "Entradas",
    value: "A",
    valueKind: "letter",
    code: "1.101",
    name: "Entrada con zancada a arabesca",
    shortName: "Zancada a arabesca",
    description:
      "Termina en arabesca sobre un pie, bien marcada al caer y con la pierna libre al menos a la horizontal. Llega corriendo al trampolín y entra con una zancada adelante; cuenta también como elemento de danza.",
  },
  {
    key: "bb_mount_roundoff_flicflac_to_stand",
    discipline: "GAF",
    apparatus: "Barra de equilibrio",
    group: "Entradas",
    value: "D",
    valueKind: "letter",
    code: "1.417",
    name: "Rondada y flik-flak hasta quedar de pie en la barra",
    shortName: "Rondada flik-flak (Tsavdaridou)",
    description:
      "De pie en la barra al terminar el flik-flak, que pasa por la vertical con una o las dos manos. La rondada, en el trampolín frente al extremo. El Tsavdaridou tiene el mismo valor: pirueta completa (360°) en el flik-flak y bajada a sentada de través con piernas abiertas.",
  },
  {
    key: "fx_stride_leap_change_to_wolf",
    discipline: "GAF",
    apparatus: "Suelo",
    group: "Saltos",
    value: "A",
    valueKind: "letter",
    code: "1.105",
    name: "Zancada con cambio a lobo",
    shortName: "Zancada con cambio a lobo",
    description:
      "Cambio de piernas en el aire y posición de lobo dentro de una misma zancada hacia adelante, impulsada desde un pie.",
  },
  {
    key: "fx_double_salto_fwd_tucked",
    discipline: "GAF",
    apparatus: "Suelo",
    group: "Mortales adelante",
    value: "E",
    valueKind: "letter",
    code: "4.501",
    name: "Doble mortal adelante agrupado",
    shortName: "Podkopayeva (doble agrupado)",
    description:
      "Dos mortales adelante en posición agrupada y sin pirueta. El otro Podkopayeva de suelo añade media pirueta (180°).",
  },
  {
    key: "mfx_double_salto_fwd_tucked",
    discipline: "GAM",
    apparatus: "Suelo",
    group: "Acrobacia adelante",
    value: "D",
    valueKind: "letter",
    code: "II.16",
    name: "Doble mortal adelante agrupado",
    shortName: "Doble mortal adelante agrupado",
    description:
      "Dos vueltas adelante seguidas con las rodillas al pecho; con media pirueta (180°) cuenta igual. Entra como mortal múltiple.",
  },
  {
    key: "mph_circle_or_flair_side_support",
    discipline: "GAM",
    apparatus: "Caballo con arcos",
    group: "Molinos y flairs",
    value: "A",
    valueKind: "letter",
    code: "II.1",
    name: "Molino o flair en apoyo lateral",
    shortName: "Molino en apoyo lateral",
    description:
      "Molino con piernas juntas en apoyo lateral; la forma con piernas abiertas, el flair, se conoce como Thomas. Puede acabar con un cuarto de giro (90°) sin que cambie el valor, y de dos iguales seguidos solo cuenta el primero.",
  },
  {
    key: "mrg_back_lever",
    discipline: "GAM",
    apparatus: "Anillas",
    group: "Fuerza y posiciones mantenidas",
    value: "A",
    valueKind: "letter",
    code: "II.7",
    name: "Plancha dorsal",
    shortName: "Plancha dorsal",
    description:
      "Posición colgada, con el cuerpo horizontal en plancha dorsal durante 2 segundos. Cada agarre falso descuenta, y doblar los brazos mientras la aguanta, también.",
  },
  {
    key: "mrg_cross_any_or_v_cross",
    discipline: "GAM",
    apparatus: "Anillas",
    group: "Fuerza y posiciones mantenidas",
    value: "C",
    valueKind: "letter",
    code: "II.15",
    name: "Cristo, cristo en ángulo o cristo con piernas verticales",
    shortName: "Cristo",
    description:
      "Vale cualquier forma de cristo, también en ángulo o con las piernas verticales (en ese caso, verticales de verdad), mantenida 2 segundos. Llegar directamente desde la suspensión dorsal no le cambia el valor: sigue siendo una C.",
  },
  {
    key: "mvt_tsukahara_stretched",
    discipline: "GAM",
    apparatus: "Salto",
    group: "Paloma lateral y Tsukahara, y dobles mortales atrás",
    value: "2,8",
    valueKind: "points",
    code: "313",
    name: "Tsukahara extendido",
    shortName: "Tsukahara extendido",
    description: "Tsukahara con el cuerpo extendido, sin pirueta.",
  },
  {
    key: "mpb_sp_swing_to_handstand",
    discipline: "GAM",
    apparatus: "Paralelas",
    group: "Elementos en apoyo o pasando por el apoyo en las dos barras",
    value: "A",
    valueKind: "letter",
    code: "II.1",
    name: "Vuelo al pino en apoyo",
    shortName: "Vuelo al pino",
    description:
      "Llegar al pino a partir de un vuelo; lo habitual es arrancar balanceándose en apoyo. Cuenta cualquier variante del vuelo.",
  },
  {
    key: "mpb_sp_stutz_fwd_to_handstand",
    discipline: "GAM",
    apparatus: "Paralelas",
    group: "Elementos en apoyo o pasando por el apoyo en las dos barras",
    value: "C",
    valueKind: "letter",
    code: "II.3",
    name: "Stützkehre adelante al pino",
    shortName: "Stützkehre adelante al pino",
    description:
      "Stützkehre adelante que termina en el pino, ya sea sobre las dos barras o sobre una sola.",
  },
  {
    key: "mhb_fl_kovacs_double_salto_bwd_tucked",
    discipline: "GAM",
    apparatus: "Barra fija",
    group: "Elementos de vuelo",
    value: "D",
    valueKind: "letter",
    code: "II.88",
    name: "Kovacs: doble mortal atrás agrupado por encima de la barra",
    shortName: "Kovacs",
    description:
      "Doble mortal atrás agrupado que cruza por encima de la barra entre la suelta y la recogida; suele salir de un vuelo adelante.",
  },
];
