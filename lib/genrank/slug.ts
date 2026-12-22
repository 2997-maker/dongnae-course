const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const isValidLeafKey = (value: string) => slugPattern.test(value);
export const isValidRegionSlug = (value: string) => slugPattern.test(value);
export const isValidUuid = (value: string) =>
  /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

export const buildQuestionSlug = (leaf: string, region: string) => leaf + '--' + region;

export function parseQuestionSlug(value: string): { leaf: string; region: string } | null {
  const parts = value.split('--');
  const [leaf, region] = parts;
  return parts.length === 2 && isValidLeafKey(leaf) && isValidRegionSlug(region)
    ? { leaf, region }
    : null;
}
