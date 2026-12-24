/**
 * Fachada de la asignación de entrenadoras (O1: titular por clase y
 * sustitución por sesión).
 *
 * Rutas, páginas, otros módulos y pruebas importan solo desde aquí; los
 * módulos de coach-assignment/ son internos (eslint.internal-boundaries.json):
 * - storage.ts: detección del candidato SQL sin aplicar (503 y accesos ocultos).
 * - access.ts: autorización por rol y sede, y elegibilidad de quien se asigna.
 * - class-coaches.ts: titulares de una clase y propagación a sesiones futuras.
 * - session-coaches.ts: sustitución en una sesión concreta.
 * - inheritance.ts: herencia de titulares en las sesiones que se generan.
 * - eligible.ts: a quién se puede poner en cada sede, para elegir antes de crear la clase.
 * - groups-by-coach.ts: qué grupos entrena cada persona, para Club.
 * - today.ts: quién está en cada sesión de Hoy.
 * - leaving.ts: quien deja el equipo deja de salir en lo que está por venir.
 * Cada operación abre su propia transacción y vuelve a autorizarlo todo, salvo
 * inheritance.ts y leaving.ts, que van dentro de la de quien las llama.
 */
export {
  getClassCoaches,
  getClassTitularsByClass,
  setClassCoaches,
} from "./coach-assignment/class-coaches";
export { getEligibleCoachesBySite } from "./coach-assignment/eligible";
export { getGroupsByCoach } from "./coach-assignment/groups-by-coach";
export { getFutureClasses, leaveFutureClasses } from "./coach-assignment/leaving";
export { getSessionCoaches, setSessionCoaches } from "./coach-assignment/session-coaches";
export { inheritClassCoachesForNewSessions } from "./coach-assignment/inheritance";
export { getSessionCoachSummaries, withSessionCoaches } from "./coach-assignment/today";
export {
  COACH_ASSIGNMENT_TABLES,
  isCoachAssignmentAvailableForPage,
  isCoachAssignmentStorageAvailable,
} from "./coach-assignment/storage";
