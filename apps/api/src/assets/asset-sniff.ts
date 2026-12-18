// File type detection by magic bytes (EP-0307). The client never states a type;
// anything that does not match a known signature is refused.

export type AssetKind = 'image' | 'video' | 'document';

export interface SniffedType {
  contentType: string;
  kind: AssetKind;
}

const ASCII = (text: string) => Buffer.from(text, 'ascii');
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// ISO base media files share the 'ftyp' box with HEIC, AVIF and M4A. Only these major brands are
// treated as MP4 video; everything else in the family is refused rather than mislabeled.
const MP4_MAJOR_BRANDS = ['isom', 'iso2', 'iso3', 'iso4', 'iso5', 'iso6', 'mp41', 'mp42', 'avc1', 'dash'] as const;

export function sniffAssetType(bytes: Buffer): SniffedType | null {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return { contentType: 'image/png', kind: 'image' };
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { contentType: 'image/jpeg', kind: 'image' };
  }
  if (bytes.length >= 6 && (bytes.subarray(0, 6).equals(ASCII('GIF87a')) || bytes.subarray(0, 6).equals(ASCII('GIF89a')))) {
    return { contentType: 'image/gif', kind: 'image' };
  }
  if (bytes.length >= 12 && bytes.subarray(0, 4).equals(ASCII('RIFF')) && bytes.subarray(8, 12).equals(ASCII('WEBP'))) {
    return { contentType: 'image/webp', kind: 'image' };
  }
  if (bytes.length >= 5 && bytes.subarray(0, 5).equals(ASCII('%PDF-'))) {
    return { contentType: 'application/pdf', kind: 'document' };
  }
  if (
    bytes.length >= 12 &&
    bytes.subarray(4, 8).equals(ASCII('ftyp')) &&
    MP4_MAJOR_BRANDS.some((brand) => bytes.subarray(8, 12).equals(ASCII(brand)))
  ) {
    return { contentType: 'video/mp4', kind: 'video' };
  }
  return null;
}
