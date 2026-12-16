declare module '@trust-source' {
  const value: { source: string; commit: string; committed: string; files: Record<string, string> };
  export default value;
}
