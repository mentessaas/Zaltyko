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

export function ExcelColumns(): JSX.Element {
  return (
    <div
      role="region"
      aria-label="Columnas que reconoce la importación"
      tabIndex={0}
      className="overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-mat"
    >
      <table className="min-w-full border-collapse bg-white text-left">
        <thead>
          <tr>
            <th scope="col" className="bg-chalk px-3 py-2">
              <span className="sr-only">Fila</span>
            </th>
            {COLUMNS.map((_, index) => (
              <th
                key={index}
                scope="col"
                className="bg-chalk px-4 py-2 text-xs font-bold text-ramp-500"
              >
                {String.fromCharCode(65 + index)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th
              scope="row"
              className="whitespace-nowrap border-b border-chalk-line px-3 py-4 text-sm text-ramp-600"
            >
              Título
            </th>
            {COLUMNS.map(([title], index) => (
              <td
                key={index}
                className="whitespace-nowrap border-b border-chalk-line px-4 py-4 font-bold"
              >
                {title}
                {index < 2 ? (
                  <span className="mt-1 block text-[0.6875rem] font-extrabold uppercase text-mat">
                    Obligatoria
                  </span>
                ) : null}
              </td>
            ))}
          </tr>
          <tr>
            <th
              scope="row"
              className="whitespace-nowrap px-3 py-4 text-sm text-ramp-600"
            >
              También vale
            </th>
            {COLUMNS.map(([, synonyms], index) => (
              <td
                key={index}
                className="whitespace-nowrap px-4 py-4 text-sm text-ramp-600"
              >
                {synonyms}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
