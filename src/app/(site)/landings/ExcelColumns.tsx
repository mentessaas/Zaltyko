const COLUMNS = [
  ["Nombre", "Nombre de la gimnasta"],
  ["Apellidos", "Apellido"],
  ["Fecha de nacimiento", "Nacimiento, F. nacimiento"],
  ["Grupo", "Grupo de entrenamiento"],
  ["Nombre del tutor", "Tutor, tutora"],
  ["Apellidos del tutor", "Apellidos tutora"],
  ["Email del tutor", "Correo, email"],
  ["Teléfono del tutor", "Móvil, teléfono"],
  ["Parentesco", "Relación"],
] as const;

/** A row per column of the sheet: on a phone, a sheet of eleven columns shows two. */
export function ExcelColumns(): JSX.Element {
  return (
    <div className="max-w-[760px] overflow-hidden rounded-[18px] bg-white">
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">Columnas que reconoce la importación</caption>
        <thead>
          <tr className="text-sm text-ramp-600">
            <th scope="col" className="w-12 bg-chalk px-3 py-2.5">
              <span className="sr-only">Columna</span>
            </th>
            <th scope="col" className="bg-chalk px-3 py-2.5">Título</th>
            <th scope="col" className="bg-chalk px-3 py-2.5">También vale</th>
          </tr>
        </thead>
        <tbody>
          {COLUMNS.map(([title, synonyms], index) => (
            <tr key={title} className="border-t border-chalk-line align-baseline">
              <td aria-hidden="true" className="bg-chalk px-3 py-3 text-center text-sm font-bold text-ramp-500">
                {String.fromCharCode(65 + index)}
              </td>
              <th scope="row" className="px-3 py-3 font-bold">
                {title}
                {index < 2 ? <span className="block text-sm font-semibold text-mat">Obligatoria</span> : null}
              </th>
              <td className="px-3 py-3 text-ramp-600">{synonyms}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
