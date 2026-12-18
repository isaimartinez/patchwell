// Font files resolve to an asset the bundler knows, which expo-font loads.
declare module '*.ttf' {
  const font: number;
  export default font;
}
declare module '*.otf' {
  const font: number;
  export default font;
}
