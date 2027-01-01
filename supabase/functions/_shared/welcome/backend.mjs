// Optional adapter for an existing server-side Supabase client. No SQL migration.
import { createWelcomeService } from './welcome.mjs';
import { createResendTransport } from './resend.mjs';

// Replace these example names with the existing enrollment table or a writable view.
// Optional columns can be omitted by setting their mapping to null.
export const enrollmentColumns = Object.freeze({
  id:'id',status:'status',studentName:'student_name',studentEmail:'student_email',
  packageKey:'package_key',amountCents:'amount_cents',currency:'currency',
  accessStartsOn:'access_starts_on',accessEndsOn:'access_ends_on',renewalTerms:'renewal_terms',
  firstDueOn:'first_due_on',secondDueOn:'second_due_on',welcomeMessageId:'welcome_message_id',
  agreementUrl:null,paidCents:null,cancellationTerms:null
});
const validName = x => typeof x==='string' && /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(x);
export function supabaseEnrollmentStore({db,table,columns={},packageCodes={}}) {
  if (!db || typeof db.from!=='function' || !validName(table)) throw new Error('Set the server-side database client and enrollment table.');
  const map={...enrollmentColumns,...columns};
  const pairs=Object.keys(enrollmentColumns).filter(key=>map[key]!=null).map(key=>[key,map[key]]);
  if (!pairs.every(([,col])=>validName(col)) || ![map.id,map.status,map.welcomeMessageId].every(validName)) {
    throw new Error('Check the enrollment column mapping.');
  }
  const projection=[...new Set(pairs.map(([,col])=>col))].join(',');
  return {
    async loadEnrollment(id) {
      const {data,error}=await db.from(table).select(projection).eq(map.id,id).maybeSingle();
      if(error) throw new Error('Cannot read the enrollment.');
      if(!data) return null;
      const record=Object.fromEntries(pairs.map(([key,col])=>[key,data[col]]));
      const code=record.packageKey;
      if (typeof code==='string' && Object.hasOwn(packageCodes,code)) record.packageKey=packageCodes[code];
      return record;
    },
    async markAccepted(id,messageId) {
      const {data,error}=await db.from(table).update({[map.welcomeMessageId]:messageId})
        .eq(map.id,id).eq(map.status,'confirmed').is(map.welcomeMessageId,null)
        .select(map.welcomeMessageId).maybeSingle();
      if (error) throw new Error('Provider accepted email but recording the message ID failed. Reconcile before retrying.');
      if(data?.[map.welcomeMessageId]===messageId) return;
      // A concurrent worker might have recorded the same provider result.
      const check=await db.from(table).select(map.welcomeMessageId).eq(map.id,id).maybeSingle();
      if (check.error || check.data?.[map.welcomeMessageId]!==messageId) {
        throw new Error('Provider accepted email but the enrollment changed. Reconcile before retrying.');
      }
    }
  };
}
export function createBootcampMailer({db,table,columns,packageCodes,env=process.env,fetchImpl}) {
  const store=supabaseEnrollmentStore({db,table,columns,packageCodes});
  const send=createResendTransport({apiKey:env.RESEND_API_KEY,from:env.WELCOME_FROM,
    replyTo:env.WELCOME_REPLY_TO || undefined,fetchImpl});
  return createWelcomeService({...store,send,allowedOrigin:env.WELCOME_APP_ORIGIN});
}
