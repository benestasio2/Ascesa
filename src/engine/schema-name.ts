/* The names of the file formats (7.1). A name, not an address: nothing is ever downloaded from it, and nobody can
   register it. Up to 0.8.0 it was written as a web address, on a domain that never belonged to the project: the files
   that carry it are still read (see the pattern of $schema in schemas/). */
export const schemaName = (format: string, version: string | number) => `urn:ascesa:schema:${format}:${version}`;
