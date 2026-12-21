/** Another copy of this app, in a frame of its own: its memory, and so its session, is separate. */
export function AppFrame({ title, src }: { title: string; src: string }) {
  return <iframe title={title} src={src} style={{ border: 0, width: '100%', height: '100%' }} />;
}
