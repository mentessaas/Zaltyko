# "Mi gimnasta"

The gymnast each girl makes on her parents' phone. Where it is used and why: [`docs/producto/crea-tu-gimnasta.md`](../../docs/producto/crea-tu-gimnasta.md).

- `build-body.ts` makes `public/gimnasta/cuerpo.bin`: one soft, childlike body for every girl, on the skeleton of `gimnasta.glb`, so that our own movements fit her.
- `src/lib/gymnast-avatar/`: `look.ts` (what she chooses, only ids), `head.ts` (face and glasses), `hair.ts` (eight hairstyles; the loose ones swing), `gymnast.ts` (the scene, the poses, the movements and the still pictures).

Rules: the choices never leave the phone; there is no choice of body and no words about it; the leotard is her group's; she is never sad and nothing is unlocked or sold.
