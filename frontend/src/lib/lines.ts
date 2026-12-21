/** How many lines a visitor would count in this code: no blank tail, any line ending. */
export const countLines = (code: string) =>
  code ? code.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n').length : 0
