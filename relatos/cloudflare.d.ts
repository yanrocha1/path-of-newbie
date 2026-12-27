/** The little this service uses of what only exists inside Cloudflare. */
declare module 'cloudflare:workers' {
  export class DurableObject<Storage> {
    protected readonly ctx: { readonly storage: Storage }
  }
}
