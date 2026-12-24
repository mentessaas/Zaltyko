# Pregunta a Anthropic: claves de API de nuestros clientes

> **Borrador. No enviado.** Lo envía Elvis, si quiere abrir la puerta 3 (ADR-0035): que cada academia use su propia clave.
> Canal: formulario de ventas de Anthropic, que es el que indica su página legal para dudas sobre autenticación
> (https://www.anthropic.com/contact-sales).

## Por qué se pregunta

La página «Legal and compliance» de Claude Code (leída el 24-12-2026) deja claras dos cosas: no se puede ofrecer entrar con la
suscripción de Claude dentro de otro producto, y quien construye un producto usa claves de API. También permite que cada
cliente gestione su propia clave, por ejemplo en un gestor de secretos, si el uso se le factura a él y no se revende. Lo que
no dice es si **nosotros**, como tercero, podemos guardarla y usarla en su nombre.

## Texto

**Subject:** May a SaaS store its customers' own Anthropic API keys?

> Hello,
>
> I run a small SaaS for gymnastics clubs in Spain. Clubs manage groups, attendance and notices to families. Much of the data
> is about minors, although only adults on the club's staff use the product.
>
> We are considering letting a club connect its own Claude Console organization by pasting an API key that the club created.
> Our server would keep the key encrypted, never show it again, and use it only for requests that the club's own staff start
> inside our product. Usage would be billed by Anthropic to the club. We would not resell, mark up or pool that usage, and we
> would never ask for Claude.ai logins or session tokens.
>
> Could you please tell us:
>
> 1. Do your Commercial Terms allow a third-party product to store and use a customer's API key in this way? Is there a method
>    you prefer, such as Workload Identity Federation or a key limited to one workspace?
> 2. Does the club need to accept anything besides its own agreement with Anthropic? Do we?
> 3. For those requests, who is the data processor for the club: Anthropic directly, under the club's agreement, or us as an
>    intermediary?
> 4. The adults on the staff write about minors, but minors never use the product. Do your guidelines for organizations serving
>    minors apply to us?
> 5. Is there a plan for inference and storage in the European Union on your own API?
>
> Thank you,

## Antes de enviarlo

- Firmar con los datos que Elvis quiera dar. El texto no nombra Zaltyko ni a ninguna persona a propósito.
- Guardar la respuesta en esta carpeta y actualizar la decisión 4 de la ADR-0035.
