import test from 'node:test';
import assert from 'node:assert/strict';
import {createBootcampMailer,supabaseEnrollmentStore} from '../../supabase/functions/_shared/welcome/backend.mjs';
import {renderWelcome} from '../../supabase/functions/_shared/welcome/welcome.mjs';

const base={
  id:'enr_sample',status:'confirmed',student_name:'Jamie',student_email:'jamie@example.org',
  selected_package:'app_access_1y',amount_cents:4900,currency:'USD',access_starts_on:'2027-04-15',
  access_ends_on:'2028-04-14',renewal_terms:'Renew from your account if you choose.',
  first_due_on:null,second_due_on:null,welcome_message_id:null,secret_field:'private'
};
function setup() {
  const row={...base};
  const calls=[];
  const db={from(table){
    assert.equal(table,'example_enrollments');
    const filters=[]; let projection,update;
    return {
      select(keys){projection=keys.split(',');return this;},
      eq(k,v){filters.push([k,v]);return this;},is(k,v){return this.eq(k,v);},
      update(values){update=values;return this;},
      async maybeSingle(){
        assert(!projection.includes('secret_field'));
        if (filters.some(([k,v])=>row[k]!==v))return {data:null};
        if(update)Object.assign(row,update);
        return {data:Object.fromEntries(projection.map(k=>[k,row[k]]))};
      }
    };
  }};
  const config={db,table:'example_enrollments',columns:{packageKey:'selected_package'},
    packageCodes:{app_access_1y:'annual'},
    env:{RESEND_API_KEY:'test',WELCOME_FROM:'WebHub Apps <sample@example.org>',WELCOME_REPLY_TO:'help@example.org'},
    fetchImpl:async(url,request)=>{calls.push(JSON.parse(request.body));return Response.json({id:'message_123'});}};
  return {row,calls,config};
}
test('saved selection reaches a single recipient through the mocked database and provider',async()=>{
  const {row,calls,config}=setup();
  const send=createBootcampMailer(config);
  const a=await Promise.all([send(base.id),send(base.id)]);
  assert.equal(a[0].id,a[1].id);
  assert.equal(row.welcome_message_id,'message_123');
  assert.equal((await send(base.id)).status,'already-accepted');
  assert.equal(calls.length,1);
  assert.deepEqual(calls[0].to,['jamie@example.org']);
  for(const body of [calls[0].html,calls[0].text]){
    assert.ok(body.includes(base.renewal_terms));
    assert.ok(body.includes('April 15, 2027') && body.includes('April 14, 2028'));
    assert.doesNotMatch(body,/\$500|\$3,500|\$250|secret_field|name@example/);
  }
});
test('no automatic sending of a pilot, incomplete annual access, or inconsistent prices',async()=>{
  for(const change of [{selected_package:'pilot'}, {renewal_terms:null},{access_starts_on:'2027-04-39'},
    {renewal_terms:'Select the $500 option.'}, {amount_cents:350000}]) {
    const {config,calls,row}=setup(); Object.assign(row,change);
    await assert.rejects(createBootcampMailer(config)(row.id));
    assert.equal(calls.length,0);
  }
});
test('an agreement link is optional and never filled with a sample URL',async()=>{
  const {config}=setup();
  const record=await supabaseEnrollmentStore(config).loadEnrollment(base.id);
  const {text,html}=renderWelcome(record);
  assert.match(text,/reply to this email/i);
  assert.doesNotMatch(html,/<a\s+href/);
  assert.match(renderWelcome({...record,agreementUrl:'https://example.org/a?x=1&y=2'},{allowedOrigin:'https://example.org'}).html,/x=1&amp;y=2/);
});
test('one confirmed cancellation policy and payment snapshot can be supplied',async()=>{
  const {config}=setup();
  const r=await supabaseEnrollmentStore(config).loadEnrollment(base.id);
  const message=renderWelcome({...r,paidCents:4900,cancellationTerms:'See clause 2 for withdrawals & refunds.'});
  assert.match(message.html,/withdrawals &amp; refunds/);
  assert.match(message.text,/withdrawals & refunds/);
  assert.match(message.text,/Payments received — \$49/);
  assert.throws(()=>renderWelcome({...r,cancellationTerms:'See our $500 option.'}));
  assert.throws(()=>renderWelcome({...r,paidCents:5200}));
});
