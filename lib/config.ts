import 'server-only';

export const getGenrankApiKey = () => process.env.GENRANK_API_KEY?.trim();
export const getKakaoRestKey = () => process.env.KAKAO_REST_API_KEY?.trim();
export const getGenrankApiBase = () => process.env.GENRANK_API_BASE?.trim() || 'https://www.genrank.com/api/v2';
export const isGenrankConfigured = () => Boolean(getGenrankApiKey());
export const isKakaoLocalConfigured = () => Boolean(getKakaoRestKey());
