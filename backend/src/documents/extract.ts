import { PageText } from './chunker';
import { FileKind } from './file-kind';

// Import the library file directly: the package index runs a debug routine when it is loaded in some setups.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const pdfParse: (data: Buffer, opts?: any) => Promise<{ numpages: number }> = require('pdf-parse/lib/pdf-parse.js');

export async function extractPages(buffer: Buffer, kind: FileKind): Promise<PageText[]> {
  if (kind === 'text') {
    return [{ page: 1, text: buffer.toString('utf8') }];
  }

  const pages: PageText[] = [];
  await pdfParse(buffer, {
    // Called once per page, in order. We keep each page's text so citations can say "page 4".
    pagerender: async (pageData: any) => {
      const content = await pageData.getTextContent({ normalizeWhitespace: true });
      const text = content.items.map((i: any) => i.str).join(' ');
      pages.push({ page: pages.length + 1, text });
      return text;
    },
  });
  return pages;
}
