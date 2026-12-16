export type Player={id:string;name:string;english?:string;clubId:string;age:number;position:string;ca:number;pa:number;value:number;wage:number;contractEnd:string;attributes:Record<string,number>};
export type League='ENG'|'ESP'|'GER'|'ITA'|'FRA';
export type Club={league?:League;id:string;name:string;cash:number;budget:number;debt:number;coach:string;points:number;gf:number;ga:number;played:number};
export type Offer={id:string;playerId:string;fee:number;due:string;status:'pending'|'accepted'|'rejected'|'completed';buyerId:string;sellerId:string};
export type Match={league?:League;date:string;home:string;away:string;hg:number;ag:number};
export type World={schema:1;dataset?:'real2021-preview-v1'|'real2021-epl-v2'|'real2021-eng-esp-v3'|'real2021-eng-esp-ger-v4'|'real2021-four-v5'|'real2021-five-v6';id:string;date:string;season:number;seed:number;revision:number;clubId:string;players:Player[];clubs:Club[];offers:Offer[];matches:Match[];messages:string[]};
export type Command={type:'advance';days:number}|{type:'offer';playerId:string;fee:number}|{type:'sign';offerId:string;wage:number;years:number};
