export const plans=['Premium','Standard','Free'];
export function memberPlan(settings,member){
 return member && plans.includes(settings.plan)?settings.plan:'Free';
}
export const memberSections=[['members','会員ページ'],['diary','マネージャー日記'],['activity','活動記録'],['gallery','フォトギャラリー'],['tickets','公演・チケット情報'],['history','イベント参加記録'],['profile','会員情報']];
export function clubSettings(c,member){
 const accounts=c.clubSettings||[];
 if(member?.adminMode)return accounts.find(a=>(a.id||'legacy')===(member.clubId||'legacy'))||accounts[0]||defaultClub();
 return accounts.find(a=>a.memberNumber&&a.memberNumber===member?.number)||accounts[0]||defaultClub();
}
function defaultClub(){return {numberKeyword:'',nameKeyword:'',displayNumber:'',displayName:'',pages:Object.fromEntries(memberSections.map(([id,title])=>[id,{title,text:id==='members'?'会員限定コンテンツをご覧いただけます。':''}]))};}
