// 오빗을 실제로 쓰는 순서. 단계마다 화면을 글로 적어, 바뀐 곳이 있으면 바로 보이게 한다.
import { office } from "./office.js";
import { screens } from "./screens.js";
import { study } from "./study.js";
import { work } from "./work.js";

export const SCENARIOS = { ...screens, ...work, ...study, ...office };
