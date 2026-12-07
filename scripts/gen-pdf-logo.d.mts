// Types of scripts/gen-pdf-logo.mjs, for the tests that read it.
export declare const PDF_LOGO_OUT: string;
export declare function pathOps(d: string): string;
export declare function rgbOf(hex: string): string;
export declare function logoOf(svg: string): { width: number; height: number; shapes: { rgb: string; ops: string }[] };
export declare function logoSource(svgFile: string): string;
export declare function logoStub(note: string): string;
