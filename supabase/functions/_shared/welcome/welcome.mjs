// Only import this module in a backend worker or server route.
import layout from './layout.mjs';

const safeId = /^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/;
const mail = /^[a-z0-9_%+'-]+(?:\.[a-z0-9_%+'-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const money = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD',minimumFractionDigits:0, maximumFractionDigits:2});
const dateFormat = new Intl.DateTimeFormat('en-US',{dateStyle:'long',timeZone:'UTC'});
const chars = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const esc = s => String(s).replace(/[&<>"']/g, c => chars[c]);

function requireValue(ok, field) {
  if (!ok) throw new Error('Invalid or missing '+field+'.');
}
function line(value, field, limit=160) {
  requireValue(typeof value === 'string' && value.trim() && value.length<=limit &&
    !/[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/u.test(value),field);
  return value.trim();
}
function date(record, key) {
  const value = record[key];
  requireValue(typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value),key);
  const d = new Date(value+'T00:00:00Z');
  requireValue(Number.isFinite(+d) && d.toISOString().slice(0,10)===value,key);
  return d;
}
function validateId(id) {
  requireValue(typeof id==='string' && safeId.test(id),'enrollment ID');
}
function agreementLink(value, origin) {
  if (value == null) return null;
  const raw = line(value,'agreement URL',2048);
  let link, allowed;
  try {
    link = new URL(raw);
    allowed = new URL(origin);
  } catch { throw new Error('Invalid agreement URL or allowed origin.'); }
  requireValue(link.protocol==='https:' && !link.username && !link.password &&
    allowed.origin===link.origin && !allowed.username && !allowed.password &&
    allowed.pathname==='/' && !allowed.search && !allowed.hash,'agreement URL or allowed origin');
  return link.href;
}

// Each branch builds its own content. Neither the other packages nor the entire
// enrollment object are embedded in the student message, even in comments.
function selectedPackage(r) {
  switch (r.packageKey) {
    case 'annual': {
      const start = date(r,'accessStartsOn');
      const end = date(r,'accessEndsOn');
      // A saved final day and a saved anniversary date are both supported.
      const days = (end-start)/86400000;
      requireValue(days>=364 && days<=366,'one-year access period');
      const renewal = line(r.renewalTerms,'renewalTerms',1000);
      requireValue(!/\$\s*(?:3,?500|500|250)(?!\d)|\b(?:introductory|standard) (?:plan|package)\b/i.test(renewal),'annual renewal terms for this package');
      return {
        title:'One-year app access', amount:4900, label:'USD for one year',
        intro:'You have a year to work through the lessons, ask Astra .3 questions and try out your own ideas in the Code Lab. Repeat any level whenever you like.',
        rows:[['Access starts',dateFormat.format(start)],['Access ends',dateFormat.format(end)],['Renewal',renewal]],
        conditions:'This package is for learning only. It does not include a job at WebHub Apps or job placement. There are no payroll deductions.'
      };
    }
    case 'introductory': {
      const first = date(r,'firstDueOn');
      const second = date(r,'secondDueOn');
      requireValue(+second - +first === 7 * 86400000,'weekly installment dates');
      return {
        title:'Introductory package', amount:50000, label:'USD total',
        intro:'You can join hands-on sessions when they fit your day. We plan to work together in a coworking space or from home. Check with us before you stop by.',
        rows:[['First installment','$250 · '+dateFormat.format(first)],['Second installment','$250 · '+dateFormat.format(second)]],
        conditions:'The two weekly payments shown above cover your full tuition. No tuition will be taken from a future paycheck. Enrollment does not guarantee a job, a start date or a salary.'
      };
    }
    case 'standard':
      return {
        title:'Standard package', amount:350000, label:'USD in deferred tuition',
        intro:'Bring your own project to our drop-in sessions. We plan to meet in a coworking space or work from home. Check with us before you stop by.',
        rows:[['At enrollment','$0 due'],['When payments begin','Only after you start a paid job at WebHub Apps.'],['If WebHub Apps does not hire you','You owe $0.']],
        conditions:'Payroll deductions require separate written authorization specifying the amounts and dates. This email does not authorize deductions. Enrollment does not guarantee a job, a start date or a salary.'
      };
    default:
      throw new Error('Missing or unsupported package selection.');
  }
}

function renderRows(rows) {
  return rows.map(([key,value])=>'<tr>'+
    '<td class="key" valign="top" width="37%" style="border-top:1px solid #c0ddd5;padding:12px 12px 12px 0;font:14px/21px Arial,sans-serif;color:#365954;">'+esc(key)+'</td>'+
    '<td class="value" valign="top" align="right" style="border-top:1px solid #c0ddd5;padding:12px 0;font:bold 15px/22px Arial,sans-serif;color:#12383a;overflow-wrap:anywhere;word-break:break-word;">'+esc(value)+'</td></tr>').join('\n');
}
function button(url) {
  if (!url) return '';
  return '<table role="presentation" class="cta" border="0" cellspacing="0" cellpadding="0"><tr>'+
    '<td align="center" bgcolor="#00675c" style="background-color:#00675c;border-radius:8px;mso-padding-alt:14px 20px;">'+
    '<a href="'+esc(url)+'" style="display:block;padding:14px 20px;color:#ffffff;text-decoration:none;font:bold 16px/21px Arial,sans-serif;">Review your agreement</a>'+
    '</td></tr></table>';
}

export function renderWelcome(record, {allowedOrigin}={}) {
  requireValue(record && record.status==='confirmed','confirmed enrollment');
  validateId(record.id);
  const name=line(record.studentName,'studentName',120);
  requireValue(!/\[(?:STUDENT|WEBHUB)_\w+\]/i.test(name),'student name');
  requireValue(typeof record.studentEmail==='string' && record.studentEmail.length<=254 &&
    record.studentEmail.indexOf('@')<=64 && mail.test(record.studentEmail),'student email');
  const plan=selectedPackage(record);
  requireValue(record.currency==='USD' && record.amountCents===plan.amount,'package amount or currency');
  const url=agreementLink(record.agreementUrl,allowedOrigin);
  const rows=plan.rows.slice();
  // Display payment history only when the backend supplies a verified amount.
  if(record.paidCents!=null) {
    requireValue(Number.isSafeInteger(record.paidCents) && record.paidCents>=0 &&
      record.paidCents<=plan.amount,'paidCents');
    if (record.packageKey==='standard') requireValue(record.paidCents===0,'standard enrollment payment');
    rows.push(['Payments received',money.format(record.paidCents/100)]);
  }
  if (record.cancellationTerms!=null) {
    const policy=line(record.cancellationTerms,'cancellationTerms',1200);
    const otherOffers={
      annual:/\$\s*(?:3,?500|500|250)(?!\d)|\b(?:introductory|standard) (?:plan|package)\b/i,
      introductory:/\$\s*(?:3,?500|49)(?!\d)|\b(?:annual|standard) (?:plan|package)\b/i,
      standard:/\$\s*(?:500|49)(?!\d)|\b(?:annual|introductory) (?:plan|package)\b/i
    };
    requireValue(!otherOffers[record.packageKey].test(policy),'package cancellation terms');
    rows.push(['Cancellation and refunds',policy]);
  }
  const fields = {
    subject:'Welcome to WebHub Apps Bootcamp',
    preview:'Your '+plan.title.toLowerCase()+' details and a first project to try.',
    studentName:name,
    opening:'We’re glad you’re here. Think of one thing you wish an app on your phone could do. That’s a great place to start, even if you’ve never written code.',
    intro:plan.intro,
    packageName:plan.title,
    price:money.format(plan.amount/100),
    priceLabel:plan.label,
    conditions:plan.conditions,
    review:url ? 'Use the link below to review your full agreement. If these details don’t match what you chose, reply before making a payment.' :
      'Reply to this email for a copy of your full agreement, including cancellation and refund terms, or if anything here doesn’t match what you chose.',
    firstProject:'Try building a grocery list. Ask Astra .3, “How can I cross off an item when I tap it?” Test the suggestion in the Code Lab. If the whole list disappears, you’ve just found your first bug to solve.',
    support:'The 18-week calendar is a guide. Take the 12 levels at your own pace. If you get stuck, reply and tell us what you tried and what happened.',
    footer:'You’re receiving this summary because you enrolled in WebHub Apps Bootcamp. This message is not a payment request or a receipt.'
  };
  const fragments = {rows:renderRows(rows),action:button(url)};
  const html = layout.replace(/\{\{([A-Za-z]+)\}\}/g, (_,key)=>{
    if(Object.hasOwn(fragments,key)) return fragments[key];
    if(!Object.hasOwn(fields,key)) throw new Error('Unknown layout field.');
    return esc(fields[key]);
  });
  const text = [
    'WebHub Apps Bootcamp','Welcome, '+name+'!',fields.opening,fields.intro,
    ['Your financial agreement',plan.title,fields.price+' '+plan.label,...rows.map(([k,v])=>k+' — '+v)].join('\n'),
    fields.conditions,fields.review,url && 'Review your agreement\n'+url,
    'Your first project\n'+fields.firstProject,fields.support,'The WebHub Apps team',fields.footer
  ].filter(Boolean).join('\n\n');
  return {subject:fields.subject,html,text};
}

// Call only from a trusted enrollment event. No public request object, price, plan,
// email or student-supplied URL is accepted by the resulting function.
export function createWelcomeService({loadEnrollment,markAccepted,send,allowedOrigin}) {
  requireValue([loadEnrollment,markAccepted,send].every(fn=>typeof fn==='function'),'service callbacks');
  const pending=new Map();
  async function deliver(id) {
    const record=await loadEnrollment(id);
    requireValue(record && record.id===id && record.status==='confirmed','confirmed enrollment or matching ID');
    if (record.welcomeMessageId) return {status:'already-accepted',id:record.welcomeMessageId};
    const message=renderWelcome(record,{allowedOrigin});
    const receipt=await send({...message,to:record.studentEmail,idempotencyKey:'bootcamp-welcome/'+id});
    requireValue(typeof receipt?.id==='string' && receipt.id.trim().length>0,'provider message ID');
    await markAccepted(id,receipt.id);
    return {status:'accepted',id:receipt.id};
  }
  return async function welcome(enrollmentId) {
    validateId(enrollmentId);
    if(!pending.has(enrollmentId)) {
      const task=deliver(enrollmentId).finally(()=>pending.delete(enrollmentId));
      pending.set(enrollmentId,task);
    }
    return pending.get(enrollmentId);
  };
}
