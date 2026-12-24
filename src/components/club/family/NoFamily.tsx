import { EmptyStage } from "../EmptyStage";

/**
 * An unlinked account and one whose access was taken away look the same on
 * purpose: it says nothing about whether a family or an email exists.
 */
export function NoFamily({ email, onlyPays = false }: { email: string | null; onlyPays?: boolean }) {
  return (
    <EmptyStage
      of="familia"
      as="h1"
      title={onlyPays ? "Aquí solo llevas las cuotas" : "Todavía no vemos a tu gimnasta"}
      className="mt-4"
    >
      <p className="break-words">
        {onlyPays
          ? "Las tienes en su pestaña. Para ver las clases, pide en el club que te den acceso."
          : `${email ? `Has entrado con ${email}. ` : ""}Pide en el club que te inviten con ese correo y aparecerá aquí.`}
      </p>
    </EmptyStage>
  );
}
