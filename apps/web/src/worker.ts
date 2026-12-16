import {execute} from '../../../packages/engine/src/index';
import type {World,Command} from '../../../packages/domain/src/index';
self.onmessage=(e:MessageEvent<{world:World;command:Command}>)=>{try{self.postMessage({world:execute(e.data.world,e.data.command)})}catch(err){self.postMessage({error:String(err)})}};
