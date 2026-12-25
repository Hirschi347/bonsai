import type { SpeciesId } from '../config/balance';
import { ramp, type Col } from './pixel';
/** Rampen von dunkel nach hell, mit leicht verschobenem Farbton: Schatten kühl, Licht warm. */
export const BARK: Record<SpeciesId, Col[]> = {
  ficus: ramp('3b3238 5e5150 85756a a89a88 c9bfa8'),
  ulme: ramp('36292b 584340 7d6251 a28465 c4a981'),
  wacholder: ramp('3a2224 63382f 8c5440 b37a58 d4a57c'),
  ahorn: ramp('33303a 545052 787468 9c9880 bdb99a'),
  ginkgo: ramp('3a3230 5f5247 877762 ad9c7f cfc09f'),
  kiefer: ramp('2a1f26 4a3634 6e5044 93705a b89678'),
  kirsche: ramp('321f2a 54343b 7a4d4b 9c6b5d bd9076'),
};
export const DEADWOOD = ramp('5f5a5c 8c8682 b3aca0 d3ccba ece6d4');
export const LEAF: Record<SpeciesId, { sommer: Col[]; fruehling: Col[]; herbst: Col[][]; winter: Col[] }> = {
  ficus: { sommer: ramp('16302c 1f4a36 2f6b3f 4f9149 86b85c'), fruehling: ramp('1a3a30 26573a 3b7d42 65a54e a2cc66'), herbst: [], winter: ramp('172e2e 214636 32633f 4f8548 7fa95c') },
  ulme: { sommer: ramp('1e3529 2f5230 4a7437 719846 a4bf62'), fruehling: ramp('29452b 446b33 6b9440 9bbb55 cbd97c'), herbst: [ramp('4a3a1e 7a5f24 a98a31 cfb14a ead57c'), ramp('4f2d1c 854a22 b8702c d99a45 efc673')], winter: ramp('3a3024 5b4a2e 7f6a3c a38c54 c4b07a') },
  wacholder: { sommer: ramp('12292c 1c4238 2d5f43 4c8150 82a865'), fruehling: ramp('163230 215040 357049 5b9655 98bf6e'), herbst: [], winter: ramp('1c2b2d 2b4038 435a40 647550 8e9868') },
  ahorn: { sommer: ramp('21382a 345631 527a39 7d9f49 b1c469'), fruehling: ramp('3b4a26 5f742f 8d9c3c b9be55 dfdb85'), herbst: [ramp('5a2a1c 93441f c96c28 e69a3f f6c96c'), ramp('4a1420 7d1c26 b52d2a dc4f35 f28a55')], winter: ramp('3a2024 5b3230 7f4c3d a06a50 bf8e6c') },
  ginkgo: { sommer: ramp('24402c 3b6035 5a853f 84a950 b7cc71'), fruehling: ramp('35502c 547637 7d9f45 abc45d d7e08a'), herbst: [ramp('5c4418 94701c cc9f27 efc93f fbe880')], winter: ramp('4a3a20 6f5a2b 98803c bfa656 dcc880') },
  kiefer: { sommer: ramp('10262a 183c34 27563c 44764a 77995c'), fruehling: ramp('142e2c 1f4a38 336a42 588d4f 9ab766'), herbst: [], winter: ramp('13252b 1d3834 2e4f3c 4a6a48 758a5b') },
  kirsche: { sommer: ramp('20382c 325834 4d7c3d 779f4c acc168'), fruehling: ramp('3d4a2a 5f7335 8a9c45 b2bd5f d8da8c'), herbst: [ramp('4f2a1e 85451f bb6d2b dc9743 f1c673'), ramp('4c1c22 7d2b2a ad452f d06d42 eba168')], winter: ramp('3a2424 5b3833 7f5340 a07355 bf956f') },
};
export const BLOSSOM = ramp('8f4a68 c47a93 e6a6b6 f7cfd3 fff1ec');
export const YELLOWED = ramp('4a4420 756a2a a3943a c9b950 e6d980');
export const BROWNED = ramp('33241e 523a2a 77563a 9a7650 b99a70');
export const GLAZE: Record<string, Col[]> = {
  ton: ramp('5a2f28 85492f ad673f cb8a58 e3b283'), rotton: ramp('3a2024 5b3230 7d4a3e 9e6852 bd8d70'), blau: ramp('1c2a46 2a456b 416a92 6a97b5 a5c6d1'),
  schiefer: ramp('26282f 3c4048 575d63 7a8181 a2a89f'), seladon: ramp('33503f 4e7057 739475 9db797 c8d6b7'), schwarz: ramp('17161d 292730 403d46 5f5b61 86817f'),
  creme: ramp('77685a a08f78 c5b598 dfd3b5 f3ebd3'), kobalt: ramp('141b45 1f2c6d 324a9a 5b78bd 98afd8'), moos: ramp('1c2c26 2e4433 48633f 6d8650 9caa6c'), antik: ramp('2c2622 4a3f33 6d5e48 928163 b8a884'),
};
export const SOIL = { dry: ramp('6a5038 8c6c4a a98a60 c4a87a'), damp: ramp('3f2e28 5a4234 755743 8f6f54'), wet: ramp('211a20 332629 463533 5d4a42') };
export const MOSS: Record<string, Col[]> = { moos: ramp('24401f 3b602a 5d8638 8bab4e'), sternmoos: ramp('355a28 578236 85ab49 b9d26e'), silbermoos: ramp('3d5550 5f7a6c 8b9f8a bcc9b0') };
export const WIRE_COL = ramp('6b3a22 a8623a d9985c');
