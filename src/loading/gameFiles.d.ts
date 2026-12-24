declare module 'virtual:game-files' {
  /** Path under public/assets → the same file's path in a build, and its bytes; empty while developing. */
  const table: Readonly<Record<string, readonly [name: string, bytes: number] | undefined>>;
  export default table;
}
