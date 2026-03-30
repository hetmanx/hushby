declare module 'js-sha1' {
  type Message = string | number[] | ArrayBuffer | Uint8Array;

  interface Hash {
    (message: Message): string;
    hex(message: Message): string;
    arrayBuffer(message: Message): ArrayBuffer;
    digest(message: Message): number[];
    array(message: Message): number[];
    create(): Hash;
    update(message: Message): Hash;
  }

  const sha1: Hash;
  export default sha1;
}
