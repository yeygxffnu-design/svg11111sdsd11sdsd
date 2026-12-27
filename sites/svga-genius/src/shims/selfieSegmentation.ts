export class SelfieSegmentation {
  constructor(config?: any) {
    const GlobalCtor = (globalThis as any)?.SelfieSegmentation;
    if (typeof GlobalCtor === 'function') {
      return new GlobalCtor(config);
    }
    throw new Error('SelfieSegmentation global not yet loaded');
  }
}

export default { SelfieSegmentation };
