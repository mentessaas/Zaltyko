# How gymnastics competitions are entered and published, country by country

Researched on 2026-12-28 with public documents only, because Elvis asked for it: «Investiga cómo es que se suben y se publican las competencias de gimnasia
en todos los países y aplícalo», and then «las cosas de artística y rítmica a veces son muy diferentes, igual por país». What Zaltyko does with it is in
[ADR-0039](../architecture/adr/0039-competitions-between-clubs.md).

**How far to trust it.** `[C]` was read in the document, `[S]` only in the summary of a search, `[I]` is a deduction, `[NF]` was not found. Spain is the best
known; Chile, Italy, Portugal, Australia and most of Africa and Asia are thin. «All countries» is not true and is not claimed: about forty were looked at.
The years of birth of Spain that the app offers come from `src/lib/rfeg/categories-2027.ts`, read in the originals on 2026-12-24; the drafts of Catalonia read
here agree with them.

## The same everywhere

1. A federation or a club publishes a **call**: usually a PDF, on a calendar or by email and WhatsApp.
2. **The club enters**, never the family, until a closing day. In bigger ones there are phases (how many, who, names) and a list of admitted.
3. Then a **draw** by category, hours, and an order that is sent to the clubs. In rhythmic the music is sent after that, named with the number.
4. **Results** by category, on paper and as a PDF.

There is no open format to exchange entries or results: Excel, CSV and PDF, and closed systems for each federation.

## What a call always says, and what an entry asks

- **Call:** who organises and a contact; day, place and hours; discipline, categories by year of birth and what each one does; places, and how many each club
  may bring; until when and how to enter; price, how to pay and what happens with who withdraws; judges; rules and how places are given; awards; music;
  licence and insurance; photos.
- **Entry:** club and contact; name, year of birth and licence; category; alone, or in which group or team; who coaches; who judges; music.

## Artistic and rhythmic are not the same

| | Artistic | Rhythmic |
|---|---|---|
| What is scored | Each apparatus: four in women, six in men | Each routine; the apparatus change every season and with the category |
| How the day runs | In groups that rotate from apparatus to apparatus | One at a time on the floor, by routine |
| Together | A **team**: they compete alone and the best scores of each apparatus are added (three in Spain, four in some of Mexico, others elsewhere) | A **group**: one routine and one score. The same gymnast often goes alone too |
| Price | Per gymnast | Per gymnast, and another one per group |
| Music | Only the floor of women | Every routine |
| Little ones | Percentages or grades instead of places in several countries | Places, with diplomas, or groups that are not ranked |

## Artistic, by country

| Country | Level / category system | Age rule | Team (on floor / count) | Low-level specifics | Source strength |
|---|---|---|---|---|---|
| Spain | Escolar/Promogym (regional), Base 1-10 (WAG) / Base 1-5 (MAG), Via Olimpica VO | Birth year | 3-5, best 3 per apparatus, min 3 teams | Obligatory sets; obligatory floor music Base 1-5 (Catalonia) | WAG good, MAG partial |
| Mexico | Niveles 1-10, Xcel, FMG national pyramid; CONADE age bands | Age at 31 Dec | 4-6 (WAG), best 4; varies by event; CONADE best 3 | Levels 1-2 awarded by percentage, not place | Good, but no 2027 FMG table |
| Argentina | Nivel E, USAG 1-5, CAG 6-9, Nivel A/Elite [S]; provincial levels | Birth year | 3-5, best 3 (BA province) | Some school levels use floor/vault or floor/bars only | Partial |
| Colombia | Semillero, Pre-Infantil, Infantil, Pre-Juvenil, Juvenil, Mayores | Birth year | 6 per team (+2 individuals) | National + CONSUGI compulsory sets | Good (nationals) |
| Chile | "Nivel 3, 5, 6..." [S] | not found | not found | - | Weak |
| Brazil | Mirim, Pre-infantil, Infantil, Juvenil; Nivel 1/2, Serie 1-4 | Age in year | 6-6-4 (Sao Paulo); best 2 (MS state) | Fixed start values per level | State level only |
| Portugal | Benjamins, Infantis, Iniciadas, Juvenis; Divisions; "graus" per apparatus | age band | not confirmed | A grade per apparatus (vault 14 to 1) | Old (2013-16 programme) |
| France | Filieres Federal / Performance / Elite; Interclubs; Avenir-Senior | Age in season | 5 max, 3 min, 4 perform, 3 count | Interclubs: choose 4 elements, club evaluators | Good (MAG pages read) |
| Italy | FGI Silver / Silver Top / Gold; Allieve, Junior, Senior (other bodies have their own) | Birth year | varies | LA-LE levels | Weak |
| UK (England/British) | Excel 1-3, NDP grades, Classic Challenge, British Aspire/Junior/Senior | Age in competition year | 4-4-3 (Excel finals) | Certificates for the grade, no minimum score | Good for WAG |
| Germany | Pflicht P1-P9, Kur modifiziert LK1-4; AK / Jugend E-D-C | Jahrgang | 5 per apparatus, best 3 (Swabia men) | Fixed exercises per P-Stufe | Regional |
| USA | Levels 1-10, Xcel Bronze-Sapphire | Age by birthday (not birth year) | not confirmed | Xcel min ages 5/6/7/8/9 [S] | Weak here |
| Canada | CCP Level 1-10, Xcel, HP (Aspire/Novice/Junior/Senior) | Birth year groups [S] | not confirmed | - | Weak |
| Australia | Levels / ALP 1-10 (being revised for 2027) [S] | not found | not found | - | Weak |

## Rhythmic, by country

| Country | Level names | Age names (2027) | Group formats seen | Apparatus fixed per category by | Music | Judges per club | Small-category awards |
|---|---|---|---|---|---|---|---|
| Spain | Base, Copa Base, Absoluto (+ regional: Escolar, Promoción, Prebase, Debutantes, Escuelas, Iniciación, Catalan N2-N10) | Prebenjamín, Benjamín, Alevín, Infantil, Cadete/Júnior, Juvenil/Sénior, 1ª, Honor, Máster | Conjunto (5 + 2 reserves), mixed/male; dúos y tríos (regional); teams | RFEG, yearly | MP3, words allowed | None at clubs' friendlies read; federations name the jury | Places; medals 1-3, diplomas 4-8 |
| Mexico | Clase I-VIII, each A/B/C; rankings Élite/B/C; USAG | Clases; CONADE 11-12 and 13-15 | Conjunto (5+1), quintetas, tercias | CONADE yearly; club classes [NF] | MP3, name includes running order | 1 per club/team, fine if missing | Places; medals 1-6 or 1-8; diploma for all |
| Argentina | Nivel B, AC2/AC3, school Inicial/Intermedio/Superior | Pre Mini, Mini, Juvenil (province) | School: groups of 2-6 | province | [NF] | [NF] | [NF] |
| Colombia | Niveles USAG 2-6 / Grupo de Edades AC1-AC4 | AC1-AC4 | individual, dúo, trío, conjunto | federation | [NF] | required (artistic) | [NF] |
| Chile | Nivel A/B (older text) | Open Junior/Senior [S] | conjuntos manos libres [S] | [NF] | [NF] | [NF] | [NF] |
| Brazil | Estreante, Nível I/II (club cups); CBG | Pré-infantil, Infantil, Juvenil, Adulto | conjunto 5, trio 3 | CBG | MP3 | [NF] | medals to all non-placed (pré-infantil, CBG) |
| Portugal | I/II Divisão | Infantis, Iniciadas, Juvenis, Juniores, Seniores | conjuntos | per scalao | MP3 by e-mail | affiliated judges | [NF] |
| France | PASS, Coupe niveaux 1-3, Régional, Fédéral A/B, National A/B/C, Performance | by age in years (7-9, 10-11, 13 and under...) | duo 2, ensemble 4-5 (Fed. B 4-6) | FFGym / region | words allowed; 45 s-1'30 | [NF] | numeric/printed ranking; podium rules vary |
| Italy | FGI Gold, Silver LA-LE | Allieve, Junior, Senior | coppia, squadra, insieme | FGI (promotion bodies differ) | [NF] | [NF] | [NF] |
| UK | NDP Grades 8-1, British (RGI), set Bronze/Silver... (Wales) | Pre-Espoir, Espoir, Pre-Junior, Junior, Senior | partnership, trio, group 5-6 (+1), mixed clubs allowed | BG | MP3, upload 1 week before | 1-2, levy if missing | medals 1-3 |
| Germany | Level A..., WK 1-11 | AK 7 ... AK 20+ | Einzel, Gruppe | DTB / state | online upload + USB | up to 4, 50 EUR per missing (Pfalz) | [NF] |
| Bulgaria | Елит, А, Б | 9, 10-11, 12-13, 14-15, women 16+ | ensemble | drawn/listed 7 days before | MP3/WAV by e-mail | [NF] | medals 1-3, diplomas 4-8 |
| USA | Levels 3-10, USA Hope, FIG; DVP groups | Child, Hope, Junior, Senior | synchronized floor group, group 3+ | USAG yearly | submitted per directives | assigned by region | medals top 3 + 50% of field (to 12th) |
| Canada | Development RGI levels 1-6, streams A/B/C; RGG levels | by age on 31 Dec | trio groups (3&4), 5 | GymCan | words allowed | [NF] | intro groups not ranked |
| Australia | ALP Levels (to 10), Senior International | [NF] | [NF] | GA | [NF] | [NF] | [NF] |

## Names of minors

Federations publish full names in start lists and results, leaning on the licence. A friendly between clubs has no licence behind it, and the Spanish
authority has ruled against a federation that put data of minors online without consent
(<https://www.aepd.es/documento/reposicion-ps-00010-2009b.pdf>) and fined a rhythmic club for making the use of images compulsory
(<https://www.aepd.es/documento/ps-00468-2021.pdf>). No guide was found, in Spain or in Mexico, about publishing the sports results of minors. That is why in
Zaltyko each club reads only its own.

## What was not found

An invitation to an artistic friendly in Spain, and any pure friendly between clubs in Mexico; the current table of ages and levels of the Mexican federation;
what the apparatus are for each «Clase» of rhythmic in Mexico; how long each gymnast is given; how the first apparatus of each group is drawn.

## Sources

- Kngu.nl: <https://Kngu.nl/assets/Publications/Gebruik-scoresysteem-voor-evenementen.pdf>
- a.storyblok.com: <https://a.storyblok.com/f/83342/x/4e081ec440/womens-artistic-competition-handbook-2026-v1.pdf> , <https://a.storyblok.com/f/83342/x/6598d0317d/ndp-grades-2024-2027-updated-oct-2026.pdf> , <https://a.storyblok.com/f/83342/x/d4710df3dd/wag-women-s-artistic-s-t-e-p-grades-2027.pdf>
- abgym.ab.ca: <https://abgym.ab.ca/app/uploads/2026/01/WAG-Handbook-2025-2026-12.19.25.pdf>
- aegroup.com: <https://www.aegroup.com/proscore/proscore.htm>
- aepd.es: <https://www.aepd.es/documento/2009-0640.pdf> , <https://www.aepd.es/documento/reposicion-ps-00010-2009b.pdf> , <https://www.aepd.es/infografias/infografia-consentimiento-menores.pdf>
- agn.pt: <https://agn.pt/images/2025-2026/GR_26/GR03_/GR03-26/GR03_2026_TAIIDivINF_Circ0326_Ver01.pdf>
- agu-gymnastics.com: <https://agu-gymnastics.com/wp-content/uploads/2026/03/WAG_2026_SeniorJunior_AsianChampionships_Zunyi_Directives-en.pdf>
- andalucia.gestionfederativa.es: <https://andalucia.gestionfederativa.es/>
- andaluciagym.com: <https://www.andaluciagym.com/calendario/> , <https://www.andaluciagym.com/wp-content/uploads/2024/08/INVITACION-ANDALUCIA-CUP-GA-2026-1.pdf> , <https://www.andaluciagym.com/wp-content/uploads/2026/01/NORMATIVA-TECNICA-GENERAL-V.6-2026.pdf>
- api.tavlingsanmalan.gymnastik.se: <https://api.tavlingsanmalan.gymnastik.se/uploads/acef33c7-43c8-4805-b4e6-45f8b0ed6d07/Inbjudan%20Sundsvallscupen%202026.pdf>
- apps.apple.com: <https://apps.apple.com/app/id6667094618> , <https://apps.apple.com/au/app/scoreable/id1614969187> , <https://apps.apple.com/us/app/6667094618>
- ausgymnasticschamps.com.au: <https://ausgymnasticschamps.com.au/> , <https://ausgymnasticschamps.com.au/compinfo/> , <https://ausgymnasticschamps.com.au/wp-content/uploads/2026/04/2026-AGC-Bulletin-2.pdf>
- auvergne-rhone-alpes.ffgym.fr: <https://auvergne-rhone-alpes.ffgym.fr/content/download/255882/1211446/version/1/file/Fiche-r%C3%A9capitulative-droit-%C3%A0-l%27image---photographes---r%C3%A9seaux-sociaux.pdf>
- backend.europeangymnastics.com: <https://backend.europeangymnastics.com/sites/default/files/paragraph/document/Directives_WAG%20Online%20Competitions%202026_1.pdf>
- batangpinoy.psc.gov.ph: <https://batangpinoy.psc.gov.ph/wp-content/uploads/2025/07/GYMNASTICS_FORM_B_2025-as-of-july-16-2025.pdf>
- boe.es: <https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673> , <https://www.boe.es/buscar/act.php?id=BOE-A-2022-24430>
- british-gymnastics.org: <https://british-gymnastics.org/gymnet>
- btv-turnen.de: <https://btv-turnen.de/sport/geraetturnen-maennlich-olympisch/wettkaempfe/2026/lvt_pfuhl/ausschreibung-261002025003.pdf> , <https://www.btv-turnen.de/sport/ueberfachlich/hinweise-kari-meldung-gymnet-2025.pdf>
- cd33.ffgym.fr: <https://cd33.ffgym.fr/content/download/250611/1182895/version/1/file/NOTE-AUX-CLUBS-POUR-LES-ENGAGEMENTS-2025-2026.pdf>
- cd44.ffgym.fr: <https://cd44.ffgym.fr/content/download/185889/829726/version/1/file/Formation-Score-Gym.pdf>
- cdi.org.mx: <https://www.cdi.org.mx/copa-cdi-de-gimnasia-artistica-2026-edicion-52-copa-de-ranqueo-cdi-rama-femenil-y-varonil/>
- cdn.sanity.io: <https://cdn.sanity.io/files/gxo21whj/production/8a303af0e98f236d393e99425e52d0f6c3787f51.pdf>
- cdn1.sportngin.com: <https://cdn1.sportngin.com/attachments/document/8428-3151297/2024Region_6_Level_9-10_Packet.pdf>
- cm-seixal.pt: <https://www.cm-seixal.pt/sites/default/files/cc094_2026_campeonato_nacional_de_infantis_ii_open_de_conjuntos.pdf>
- consugi.com: <https://consugi.com/wp-content/uploads/2026/01/REGLAMENTACION_2026-2029_090126.pdf> , <https://consugi.com/wp-content/uploads/2026/03/Directivas_Copa-Sudamericano_AER_Buenos-Aires-2026.pdf> , <https://consugi.com/wp-content/uploads/2026/08/Copa-Abierta-Senior-_Lima_GAM_GAF_2026.pdf>
- consugisoft.com: <https://consugisoft.com/>
- copagimnasta.com: <https://copagimnasta.com/>
- csmg.cz: <https://www.csmg.cz/files/dokumenty/rozpisy-zavody/domaci/domaci-2024/2024-carlsbad-rg-cup-proposition-cz-en.pdf>
- cupavefenix.org: <https://www.cupavefenix.org/>
- delfino.cr: <https://delfino.cr/2026/09/mas-de-300-gimnastas-disputaran-el-campeonato-nacional-de-gimnasia-ritmica-2026>
- dev.desarrolloweb.ipn.mx: <https://www.dev.desarrolloweb.ipn.mx/assets/files/deportes/docs/2026/Convotarorias/conv-camp-estatal-gimnasia26.pdf>
- diputados.gob.mx: <https://www.diputados.gob.mx/LeyesBiblio/pdf/LFPDPPP.pdf> , <https://www.diputados.gob.mx/LeyesBiblio/pdf/LGDNNA.pdf>
- docs.gymart.org: <https://docs.gymart.org/getting-started/pricing.md> , <https://docs.gymart.org/judges-companion/index/score-entry-modes.md> , <https://docs.gymart.org/llms.txt>
- dutchgymnastics.nl: <https://dutchgymnastics.nl/assets/Publications/e0c2165626/Handboek_RayonWF_2025-2026-v2.pdf>
- educaciontuc.gov.ar: <https://www.educaciontuc.gov.ar/wp-content/uploads/2026/04/REGLAM.GIMNASIAARTIST.FEMENINA2026.pdf> , <https://www.educaciontuc.gov.ar/wp-content/uploads/2026/04/REGLAMENTOGIMNASIARTMICA2026.pdf>
- ego-gymnastics.gr: <https://www.ego-gymnastics.gr/wp-content/uploads/2026/04/%CE%A0%CF%81%CE%BF%CE%BA%CE%AE%CF%81%CF%85%CE%BE%CE%B7-%CE%A0%CE%B1%CE%BD%CE%B5%CE%BB%CE%BB.-%CE%A0%CF%81%CF%89%CF%84.-%CE%95%CE%93-%CE%93-%CE%BA%CE%B1%CF%84.-2026.pdf>
- elancasti.com.ar: <https://www.elancasti.com.ar/deportes/primer-torneo-provincial-federativo-n618199>
- espace-membre.ffgym.be: <https://espace-membre.ffgym.be/medias/5200/fiche-info-droit-l-image.pdf>
- estrellas.clubcarbonell.com: <https://estrellas.clubcarbonell.com/2026.html>
- europeangymnastics.com: <https://www.europeangymnastics.com/news/smartscoring-partnership-extended>
- euskadi.eus: <https://www.euskadi.eus/contenidos/informacion/aurkibidea2026/es_def/adjuntos/Gimnasia-Ri-tmica-26-Normativa-1-.pdf>
- fbgargentina.com: <https://fbgargentina.com/artistica-femenina/reglamentos/>
- fbgr.org: <https://fbgr.org/images/Reglament_DSK_2026_Final.pdf>
- fedecolgim.co: <https://www.fedecolgim.co/DocsCirculares/2026/Circular016AclaracionUSAGGR.pdf> , <https://www.fedecolgim.co/DocsResoluciones/2026/Res010CampeonatoNacionalGimnasiaArtisticaMedellinANT2026.pdf> , <https://www.fedecolgim.co/DocsResoluciones/2026/Res013SistemaClasificatorioSeleccionesGimnasiaRitmicaPrimerSemestre2026FINAL.pdf>
- federaciongimnasia.com: <https://www.federaciongimnasia.com/> , <https://www.federaciongimnasia.com/documentos?categoria=resultado>
- federginnastica.it: <https://www.federginnastica.it/images/documenti/2025/1_ARTISTICA_MASCHILE_FEMMINILE/SERIE_A/ANCONA/serie_a2/Classifica_Campionato_GAF_A2.pdf> , <https://www.federginnastica.it/phocadownload/2025/08/FGI%20-%20TUNS%202026%20%2020250729-agg.pdf> , <https://www.federginnastica.it/phocadownload/Procedure_federali2017/Procedure%20%20agg.%203%20marzo.pdf>
- fenaude.cl: <https://fenaude.cl/wp-content/uploads/2024/11/Bases-Especificas-Gimnasia-Ritmica-2024-copia-1.pdf>
- ffgym.be: <https://ffgym.be/medias/5140/re-glement-technique-ge-ne-ral-saison-2024-2025-aot-2024.pdf>
- ffgym.fr: <https://www.ffgym.fr/download/6a733168faef1623478b4595/GR%20-%20R%C3%A8glement%20technique%202026-2027.pdf>
- fgcv.es: <https://fgcv.es/resultados-fgcv-28-y-29-nov/> , <https://fgcv.es/wp-content/uploads/2026/12/GR_JUNIOR_IND_N1.pdf>
- fgp-ginastica.pt: <https://www.fgp-ginastica.pt/_usr/regulamentos/1503qpjg5s.pdf>
- fmgimnasia.com: <https://www.fmgimnasia.com/> , <https://www.fmgimnasia.com/wp-content/uploads/2025/12/20251219-Normativa-serie-basica-2026.pdf> , <https://www.fmgimnasia.com/wp-content/uploads/2025/12/normativa_tecnica_gam_2026.pdf>
- fmgimnasia.org: <http://fmgimnasia.org/fmg/162-convocatorias/eventos> , <http://www.fmgimnasia.org/AvisoPrivacidad.aspx> , <http://www.fmgimnasia.org/index.php/eventos>
- form.jotform.com: <https://form.jotform.com/260903402760349> , <https://form.jotform.com/261004407532344>
- fpginastica.com.br: <http://www.fpginastica.com.br/wp-content/uploads/2026/02/Regulamento-Taca-SP-GAF-2026.pdf>
- frgimnastica.com: <https://frgimnastica.com/storage/2754/652d719035660_63dd08da4620d_2023-Regulament-competitional-Gimnastic%C4%83-pentru-to%C8%9Bi%2BAcro-Final.pdf> , <https://frgimnastica.com/storage/4022/681c5c1e25080_0.-Buletin-informativ-2025V2.pdf>
- fundesporte.ms.gov.br: <https://www.fundesporte.ms.gov.br/wp-content/uploads/2026/05/REGULAMENTO-G.ARTISTICA-FEMININA-11e12-ANOS.pdf>
- g5noticias.cl: <https://g5noticias.cl/2026/09/26/enrique-hidalgo-liderara-nuevo-periodo-de-la-federacion-nacional-de-gimnasia-de-chile/>
- gimcat.com: <https://gimcat.com/> , <https://gimcat.com/wp-content/uploads/2026/04/RFEG_DOC_10_REGLAMENT-GENERAL-DE-COMPETICIONS-RFEG-2019.pdf> , <https://gimcat.com/wp-content/uploads/2026/12/GAF_Normativa-Tecnica-BASE-2027.pdf>
- gimnasiargentina.com: <https://gimnasiargentina.com/calendario-cag/> , <https://gimnasiargentina.com/wp-content/uploads/2021/05/REGLAMENTO-TECNICO-CAG-2021.pdf>
- gimnasiaritmica.com: <https://gimnasiaritmica.com/puntuacion/categorias>
- gimnasiatv.mx: <http://www.gimnasiatv.mx/convocatorias/CONVOCATORIA_R5_EVENTO_424.pdf>
- gimnastur.com: <https://www.gimnastur.com/udecontrol_datos/FileManager/RITMICA/RITMICA%202026/promocion2026grnormativa.pdf>
- ginasticario.com.br: <https://ginasticario.com.br/wp-content/uploads/2023/01/Regulamento-Geral-2022.pdf>
- gob.mx: <https://www.gob.mx/cms/uploads/attachment/file/1046201/Gim_Art_Var_ON_2026.pdf> , <https://www.gob.mx/cms/uploads/attachment/file/1103813/Gim_Art_Fem_ON_2027.pdf> , <https://www.gob.mx/cms/uploads/attachment/file/1103815/Gim_Ritmica_ON_2027.pdf>
- gulftoday.ae: <https://www.gulftoday.ae/sport/2025/05/21/over-750-to-compete-at-dubai-open-for-gymnastics-academies-championship>
- gym.org.il: <http://www.gym.org.il>
- gymbc.org: <https://www.gymbc.org/media/nm2oyzvq/2025-26-gymbc-sanctioning-info-package.pdf>
- gymcan.org: <https://gymcan.org/>
- gymdanmark.dk: <https://gymdanmark.dk/wp-content/uploads/2026/01/Indbydelse-regionsraekken-7-8-marts.pdf>
- gymfed.cz: <https://www.gymfed.cz/data/akce/003/971/ART_2026_WCup_Apparatus_Cottbus_Directives.pdf> , <https://www.gymfed.cz/data/akce/003/977/WAG_2026_Cont-Champs_Zagreb_Directives.pdf> , <https://www.gymfed.cz/data/akce/004/229/SCALABISCUP_2026.pdf>
- gymfedindia.com: <https://gymfedindia.com/results/championships> , <https://gymfedindia.com/uploads/media/1786012357_8b806de0d1190475fae8.pdf>
- gymnastics.org.au: <https://www.gymnastics.org.au/content/australian-gymnastics-championships-live-scoring>
- gymnastics.sport: <https://www.gymnastics.sport/publicdir/rules/files/en_1.1%20-%20RG%20Code%20of%20Points%202025-2028%20(mark-up> , <https://www.gymnastics.sport/publicdir/rules/files/en_1.1%20-%20Technical%20Regulations%202027.pdf> , <https://www.gymnastics.sport/publicdir/rules/files/en_1.6%20-%20ART%20World%20Challenge%20Cup%20Rules%202025-2028.pdf>
- gymnasticsireland.com: <https://www.gymnasticsireland.com/events-results/national-series-rhythmic-national-apparatus-teams-groups-championships-2026>
- gymnasticsnz.com: <https://www.gymnasticsnz.com/events-calendar-results/> , <https://www.gymnasticsnz.com/wp-content/uploads/2026/04/2026-NZ-GymClub-Challenge-Handbook-Mar26.pdf> , <https://www.gymnasticsnz.com/wp-content/uploads/2026/07/2026-Carole-Petrie-Recreational-Invitational-Information.pdf>
- gymnasticsont.uplifterinc.com: <https://gymnasticsont.uplifterinc.com/pages/events/wag-events/wag-canadian-championships/>
- gymnasticsontario.ca: <https://www.gymnasticsontario.ca/download/527/rhythmic-gymnastics-chart-resources/49095/2026-gymcan-rgi-rgg-development-program-summary.pdf> , <https://www.gymnasticsontario.ca/download/569/tg-ontario-rules-regulations-resources/49907/section-c-general-competition-information-3.pdf> , <https://www.gymnasticsontario.ca/results>
- gymnasticssa.co.za: <https://gymnasticssa.co.za/events/>
- gymnastik-international.de: <https://gymnastik-international.de/wp-content/uploads/2025/10/GR_2026_Itl-Events_Fellbach-Schmiden_Directives-en.pdf>
- gymogturn.no: <https://gymogturn.no/wp-content/uploads/2025/10/RG-invitasjon-Ifact-NC-2-nasj.klasse-og-nasj.konk_.-SO-Holmestrand-2026.pdf> , <https://gymogturn.no/wp-content/uploads/2026/05/ART_2026_Itl-Events_Cairo_Directives-en.pdf>
- ibeescore.com: <https://ibeescore.com/software-de-gestion-de-competiciones-de-gimnasia/>
- image.aausports.org: <https://image.aausports.org/dnn/gymnastics/2027/AAU2027GYMNASTICSRULEBOOK.pdf>
- imd.sevilla.org: <https://imd.sevilla.org/programas-deportivos/juegos-deportivos-municipales/normativa-y-circulares/CIRCULARGIMNASIAARTISTICA2026.pdf>
- intranet.fmgimnasia.org: <http://intranet.fmgimnasia.org//Archivos/EventoConvocatoria/649.pdf> , <http://intranet.fmgimnasia.org/Archivos/EventoConvocatoria/108.pdf> , <http://intranet.fmgimnasia.org/Archivos/EventoConvocatoria/509.pdf>
- irp.cdn-website.com: <https://irp.cdn-website.com/35bbb29a/files/uploaded/Programmi+Tecnici+Ginnastica+Ritmica+2027.pdf> , <https://irp.cdn-website.com/3c4fcf6a08014c4392e3866bb41d3b00/files/uploaded/World+Class+Invitational+Meet+Information+2027+rev.pdf>
- isde.gob.mx: <https://isde.gob.mx/wp-content/uploads/2025/11/Anexo-Tecnico-Gimnasia-Varonil-2026.pdf>
- isplus.com: <https://isplus.com/article/view/isp202608270060>
- jpn-gym.or.jp: <https://jpn-gym.or.jp/> , <https://jpn-gym.or.jp/wp-content/uploads/2026/04/20260528_RG_2026challengecup_yoko.pdf> , <https://jpn-gym.or.jp/wp-content/uploads/2026/06/2026_U12.15-TAIKAI-YOKO-2.pdf>
- judgemate.com: <https://www.judgemate.com/en/sports/rhythmic-gymnastics/alternatives/rgform>
- juegos.gba.gob.ar: <https://juegos.gba.gob.ar/wp-content/uploads/2026/reglamentos/especificos/deportes_juveniles/gimnasia_artistica.pdf>
- juegosmunicipales.lasrozas.es: <https://juegosmunicipales.lasrozas.es/es/event/view/138910-gimnasia-ritmica>
- kscore.ca: <https://kscore.ca> , <https://kscore.ca/about>
- leapscores.com: <https://leapscores.com/gymnastics-meet-software-compared.php>
- matsz.hu: <https://matsz.hu/downloads/aerobik/versenykiirasok/Magyar_Kupa_altalanos_Versenykiiras_2026.pdf>
- media-cdn.incrowdsports.com: <https://media-cdn.incrowdsports.com/c8ce4dd0-282c-4e65-bb1e-d7f0bc6d6b57.pdf>
- meetscoresonline.com: <https://meetscoresonline.com/Help.Athletes.Complete-Meet> , <https://meetscoresonline.com/completemeet> , <https://www.meetscoresonline.com/mobile.privacy>
- memberportal.british-gymnastics.org: <https://memberportal.british-gymnastics.org/CRM/Library/>
- members.usagym.org: <https://members.usagym.org/PDFs/Member%20Services/Sanction/myusagym_instructions.pdf> , <https://members.usagym.org/PDFs/safesport/faq_eventdirectors.pdf> , <https://members.usagym.org/pages/membership/pages/myusagym.html>
- metrum.poznan.pl: <https://www.metrum.poznan.pl/photos/Regulamin%20I%20OMGA%20Skoki%2013_06_2026%20(1>
- mitcham.gymnastics.org.au: <https://mitcham.gymnastics.org.au/wp-content/uploads/2020/02/member-protection-policy.pdf>
- mms.gov.ua: <https://mms.gov.ua/storage/app/uploads/public/681/9fe/f92/6819fef924de6921959686.pdf>
- moncompte.ffgym.fr: <https://moncompte.ffgym.fr/download/6a885f1bfaef1625298b4582/GAM-GAF%20-%20R%C3%A8glement%20technique%202026-2027%20-%20V2.pdf> , <https://moncompte.ffgym.fr/download/6aa2ba65faef1697608b4582/GR%20-%20Brochure%20des%20programmes%20FFGym%202026-2027.pdf>
- nataliaescaleracup.com: <https://nataliaescaleracup.com/docs/Convocatoria.pdf>
- natigym.com.au: <https://natigym.com.au/competition/ndgc-competition-online-entry-forms/knox-senior-wag-invitational/>
- nationalgym.org: <https://nationalgym.org/competitions> , <https://nationalgym.org/sanctions/> , <https://nationalgym.org/wp-content/uploads/2024/02/NGA-RP-1.pdf>
- nl.gob.mx: <https://www.nl.gob.mx/es/publicaciones/aviso-de-privacidad-integral-para-el-tratamiento-datos-personales-procesos-olimpiada-nacional-CONADE-2026>
- noticiassin.com: <https://noticiassin.com/deportes/mas-deportes/2026/12/04/fedogim-celebrara-este-domingo-el-nacional-estrellas-del-futuro-2182616>
- notiver.com: <https://www.notiver.com/eldeporte/invitan-a-la-copa-veracruz-de-gimnasia-ritmica-2026/>
- ntbwelt.de: <https://www.ntbwelt.de/fileadmin/user_upload/07_Sonstiges/Impressum_Datenschutz/PDF/Infopflichten_Meldungen_Wettkaempfe-NTB_01.pdf>
- oceaniagymnastics.org: <https://www.oceaniagymnastics.org/news>
- ottawagc.uplifterinc.com: <https://ottawagc.uplifterinc.com/sites/files/MAG%20Directives%20-%201st%20ON%20Cup%20-%20v.2025.09.12.pdf>
- pfaelzer-turnerbund.de: <https://www.pfaelzer-turnerbund.de/fileadmin/user_upload/PTB_Webseite/Wettkampfsport/Rhythmische_Sportgymnastik/Ausschreibungen/2027/PTB_RSG_Auschreibung_LM_LC_2027_Entwurf..pdf>
- registracije.gimnasticna-zveza.si: <https://registracije.gimnasticna-zveza.si/GetFile.ashx?id=22340>
- registry.gymdata.online: <http://registry.gymdata.online/>
- results.smartscoring.com: <https://results.smartscoring.com/about>
- rfeg.gestionfederativa.es: <https://rfeg.gestionfederativa.es/home>
- rfegimnasia.es: <https://rfegimnasia.es/getdata/Getfilenoattachmentmicrosites/name/9ff8b4d16a16f47baddb7bd46a27ae03.pdf> , <https://rfegimnasia.es/wp-content/uploads/2026/02/NORMATIVA-TECNICA_GAF_2026.pdf> , <https://rfegimnasia.es/wp-content/uploads/2026/03/NORMATIVA-TECNICA-GR-2026.pdf>
- rgscore.eu: <https://www.rgscore.eu/es/guides/rhythmic-gymnastics-results-and-registration>
- sagfms.sagf.co.za: <https://sagfms.sagf.co.za/Calendar/Event-Detail.aspx?EId=440>
- schwaz.sportunion.at: <https://schwaz.sportunion.at/wp-content/uploads/Turn10-OeM-Bregenz-2026-Ausschreibung.pdf>
- score-master.com: <https://www.score-master.com/SM_Help.pdf>
- scoreexpress.be: <https://scoreexpress.be/node/6>
- scoreflippers.com: <https://scoreflippers.com/>
- scoreking.com: <https://scoreking.com/faq.php>
- sge.cbginastica.com.br: <https://sge.cbginastica.com.br/> , <https://sge.cbginastica.com.br/_uploads/orgaoAnexo/1RWtcXjUEvObxvtJWbjrHxPVduvobMN1q.pdf>
- sgg.gimnasiargentina.com: <https://sgg.gimnasiargentina.com/login>
- singaporegymnastics.org.sg: <https://www.singaporegymnastics.org.sg/news> , <https://www.singaporegymnastics.org.sg/ourevents/gymnastics-carnival>
- sites.google.com: <https://sites.google.com/view/gimnasiaartsticafemenil/copas-internacionales>
- sportevents.com.co: <https://sportevents.com.co/es/eventos/nacional-art-medellin-2026/>
- sportgymrus.ru: <https://www.sportgymrus.ru/uploads/media_manager/2026/03/rg2026itl-eventstbilisi-direktivy.pdf>
- sportlomo.com: <https://sportlomo.com/events-tournaments/>
- sporttech.io: <https://sporttech.io/>
- sportzsoftlivemeet.com: <https://sportzsoftlivemeet.com/>
- static.usagym.org: <https://static.usagym.org/PDFs/Men/events/26dpdirectives2.pdf> , <https://static.usagym.org/PDFs/Rhythmic/Rules/rp/3_competitionstructure.pdf> , <https://static.usagym.org/PDFs/Women/Rules/Rules%20and%20Policies/2022/06_xcelprogram.pdf>
- stb.de: <https://www.stb.de/fileadmin/STB.de/Turnsportarten/Geraetturnen/Ausschreibungen/2026/2026_Ausschreibung_Einzel_LK_weiblich.pdf> , <https://www.stb.de/fileadmin/STB.de/Turnsportarten/Geraetturnen/Ausschreibungen/2026/2026_Ausschreibung_Mannschaft_P__m_.pdf>
- stv-fsg.ch: <https://www.stv-fsg.ch/fileadmin/user_upload/Hauptseite/Sport/Geraeteturnen/Reglemente/Einzelgeraeteturnen_Weisungen_ab_2026_d.pdf> , <https://www.stv-fsg.ch/fileadmin/user_upload/Microsites/SM_Vereinsturnen_Jugend/Wettkampf/WV_SMVJ_2025_d.pdf>
- support.gymnastics.org.au: <https://support.gymnastics.org.au/>
- tcf.gov.tr: <https://www.tcf.gov.tr/wp-content/uploads/2025/12/2026-yili-yurt-ici-uluslararasi-yarisma-duzenleme-kriterleri-vs.pdf>
- topritmica.com: <https://topritmica.com/categorias-gimnasia-ritmica-2027/>
- trtucfindivsynchro.ffgym.fr: <https://trtucfindivsynchro.ffgym.fr/download/69ff4d84faef162e6a8b4574/CDF%20TR-TU%202026_Note%20technique.pdf>
- tul.fi: <https://tul.fi/wp-content/uploads/2018/03/TULn-joukkuevoimistelukilpailujen-jarjestamisohje-17.1.2026-tarkistettu.pdf>
- tyj.beijing.gov.cn: <https://tyj.beijing.gov.cn/bjsports/ztzl/qsnty/rcap/743626356/2025052210020532185.pdf>
- upag-pagu.com: <https://upag-pagu.com/wp-content/uploads/2025/05/CODIGO-GAF_2025-2028_Espanol-Final.pdf> , <https://upag-pagu.com/wp-content/uploads/2025/07/Itl-Events-UY2025_Directives-es.pdf>
- usaigc.com: <https://usaigc.com/wp-content/uploads/2026/10/USAIGC-RULES-POLICIES-2026-2027-FINAL.pdf> , <https://www.usaigc.com/sanction_form.cfm>
- visitdubai.com: <https://www.visitdubai.com/en/festivals-and-events/dubai-events-calendar/dynasty-gymnastics-cup>
- voimistelu.fi: <https://www.voimistelu.fi/materiaalipankki/wp-content/uploads/sites/2/2025/07/2025-2026-Saannot-Tanssi-Cup-.pdf>
- westernmassgym.com: <https://www.westernmassgym.com/bay-state-invitational>
- winsportsolution.com: <https://winsportsolution.com/> , <https://winsportsolution.com/public/img/events/documents/event-561/Dosier_1aFase_LigaFederaciones.pdf>
- woga.net: <https://www.woga.net/?p=6998>
- ximnasia.com: <https://www.ximnasia.com/almacen/archivos/anexo5-normativa-tasas-e-cotas-licenzas-2027.pdf> , <https://www.ximnasia.com/almacen/archivos/anexo8-calendario-provisional-galego-2027.pdf> , <https://www.ximnasia.com/almacen/archivos/bases-ii-copa-atla--ntica-.pdf>
