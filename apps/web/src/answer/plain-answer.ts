import type { HelperAnswer } from '@tender/contract';

export const sayYes: HelperAnswer = { isAgreed: true, offer: null, words: null };
export const sayNo: HelperAnswer = { isAgreed: false, offer: null, words: null };
