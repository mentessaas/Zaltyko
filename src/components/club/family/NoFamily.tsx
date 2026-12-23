/**
 * An unlinked account and one whose access was taken away look the same on
 * purpose: it says nothing about whether a family or an email exists.
 */
export function NoFamily({ email, onlyPays = false }: { email: string | null; onlyPays?: boolean }) {
  return (
    <section className="grid max-w-[560px] gap-3 py-10">
      <h1 className="text-[31px] font-bold lg:text-[40px]">
        {onlyPays ? "Aquí solo llevas las cuotas" : "Todavía no vemos a tu gimnasta"}
      </h1>
      <p className="break-words text-lg text-club-soft">
        {onlyPays
          ? "Las tienes en su pestaña. Para ver las clases, pide en el club que te den acceso."
          : `${email ? `Has entrado con ${email}. ` : ""}Pide en el club que te inviten con ese correo y aparecerá aquí.`}
      </p>
    </section>
  );
}
