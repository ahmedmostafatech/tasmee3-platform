import { afterEach,beforeEach,describe,expect,it,vi } from 'vitest';

const { admin,verifyAdmin,logAudit,chain }=vi.hoisted(()=>{
  const chain={select:vi.fn(),eq:vi.fn(),in:vi.fn(),not:vi.fn(),limit:vi.fn(),single:vi.fn(),update:vi.fn(),delete:vi.fn(),then:vi.fn()};
  return {chain,verifyAdmin:vi.fn(),logAudit:vi.fn(),admin:{from:vi.fn(),rpc:vi.fn(),auth:{admin:{createUser:vi.fn(),updateUserById:vi.fn(),deleteUser:vi.fn(),getUserById:vi.fn()},resetPasswordForEmail:vi.fn()}}};
});
vi.mock('../_shared/auth.ts',()=>({verifyAdmin,logAudit}));
const actorId='51000000-0000-4000-8000-000000000001';
const targetId='51000000-0000-4000-8000-000000000002';
const studentId='51000000-0000-4000-8000-000000000003';
let handle:(request:Request)=>Promise<Response>;
const send=(body:unknown)=>handle(new Request('https://edge.example',{method:'POST',headers:{Authorization:'Bearer test-session'},body:JSON.stringify(body)}));

beforeEach(()=>{
  vi.resetAllMocks();vi.resetModules();
  vi.stubGlobal('Deno',{serve:(handler:typeof handle)=>{handle=handler;},env:{get:()=>undefined}});
  for(const method of ['select','eq','in','not','update','delete'] as const)chain[method].mockReturnValue(chain);
  chain.single.mockResolvedValue({data:{id:targetId,role:'teacher',status:'pending',display_name:'Teacher'},error:null});
  chain.limit.mockResolvedValue({data:[],error:null});
  chain.then.mockImplementation(resolve=>resolve({data:[],error:null}));
  admin.from.mockReturnValue(chain);
  admin.rpc.mockResolvedValue({data:false,error:null});
  admin.auth.admin.createUser.mockResolvedValue({data:{user:{id:targetId}},error:null});
  admin.auth.admin.updateUserById.mockResolvedValue({error:null});
  admin.auth.admin.deleteUser.mockResolvedValue({error:null});
  admin.auth.admin.getUserById.mockResolvedValue({data:{user:{id:targetId,email:'teacher@example.invalid'}},error:null});
  admin.auth.resetPasswordForEmail.mockResolvedValue({error:null});
  verifyAdmin.mockResolvedValue({user:{id:actorId},supabase:admin});
  logAudit.mockResolvedValue(undefined);
});
afterEach(()=>vi.unstubAllGlobals());

describe('admin-user-manage',()=>{
  beforeEach(async()=>{await import('../admin-user-manage/index');});
  it('does not expose the old manual teacher-approval action',async()=>{
    expect((await send({action:'approve',targetUserId:targetId})).status).toBe(400);
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled();
  });
  it.each(['suspend','unsuspend'])('audits %s',async action=>{
    expect((await send({action,targetUserId:targetId})).status).toBe(200);
    expect(logAudit).toHaveBeenCalledWith(admin,actorId,'super_admin',`user_${action}`,'user',targetId,{});
  });
  it('sets a password and confirms a legacy pending teacher without sending email', async () => {
    const password = 'test-only-new-password';
    const response = await send({action:'set_password',targetUserId:targetId,password});
    expect(response.status).toBe(200);
    expect(admin.auth.admin.updateUserById).toHaveBeenCalledWith(targetId,{password,email_confirm:true,app_metadata:{role:'teacher'}});
    expect(chain.update).toHaveBeenCalledWith({status:'active'});
    expect(admin.auth.resetPasswordForEmail).not.toHaveBeenCalled();
    expect(logAudit).toHaveBeenCalledWith(admin,actorId,'super_admin','user_set_password','user',targetId,{});
    expect(await response.text()).not.toContain(password);
  });
  it('keeps a suspended teacher suspended when the password changes', async () => {
    chain.single.mockResolvedValue({data:{id:targetId,role:'teacher',status:'suspended',display_name:'Teacher'},error:null});
    expect((await send({action:'set_password',targetUserId:targetId,password:'test-only-new-password'})).status).toBe(200);
    expect(chain.update).not.toHaveBeenCalled();
    expect(admin.auth.admin.updateUserById.mock.calls[0][1]).not.toHaveProperty('ban_duration');
  });
  it('rejects an absent or short password and changing a student password', async () => {
    expect((await send({action:'set_password',targetUserId:targetId})).status).toBe(400);
    expect((await send({action:'set_password',targetUserId:targetId,password:'short'})).status).toBe(400);
    chain.single.mockResolvedValue({data:{id:targetId,role:'student',display_name:'Student'},error:null});
    expect((await send({action:'set_password',targetUserId:targetId,password:'test-only-new-password'})).status).toBe(400);
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled();
  });
  it('requires typed confirmation before deletion',async()=>{
    expect((await send({action:'delete',targetUserId:targetId,confirmation:'wrong'})).status).toBe(400);
    expect(admin.auth.admin.deleteUser).not.toHaveBeenCalled();
    expect(logAudit).not.toHaveBeenCalled();
  });
  it('deletes an empty teacher account with an audit trail',async()=>{
    expect((await send({action:'delete',targetUserId:targetId,confirmation:'Teacher'})).status).toBe(200);
    expect(admin.auth.admin.deleteUser).toHaveBeenCalledWith(targetId);
    expect(logAudit).toHaveBeenCalledWith(admin,actorId,'super_admin','user_delete','user',targetId,{});
  });
  it('refuses teacher deletion while linked student identities would be orphaned',async()=>{
    admin.rpc.mockResolvedValue({data:true,error:null});
    expect((await send({action:'delete',targetUserId:targetId,confirmation:'Teacher'})).status).toBe(409);
    expect(admin.auth.admin.deleteUser).not.toHaveBeenCalled();
  });
  it('erases an orphaned student and cascaded progress without an auth id',async()=>{
    chain.single.mockResolvedValue({data:{id:studentId,auth_user_id:null,display_name:'Student'},error:null});
    expect((await send({action:'erase_student',targetStudentId:studentId,confirmation:'Student'})).status).toBe(200);
    expect(chain.delete).toHaveBeenCalled();
    expect(admin.auth.admin.deleteUser).not.toHaveBeenCalled();
    expect(logAudit).toHaveBeenCalledWith(admin,actorId,'super_admin','user_erase_student','student',studentId,{});
  });
  it('erases both auth identity and roster for a linked student',async()=>{
    chain.single.mockResolvedValue({data:{id:studentId,auth_user_id:targetId,display_name:'Student'},error:null});
    expect((await send({action:'erase_student',targetStudentId:studentId,confirmation:'Student'})).status).toBe(200);
    expect(admin.auth.admin.deleteUser).toHaveBeenCalledWith(targetId);
    expect(chain.delete).toHaveBeenCalled();
  });
  it('protects the administrator account from self-deletion',async()=>{
    chain.single.mockResolvedValue({data:{id:actorId,role:'super_admin',display_name:'Admin'},error:null});
    expect((await send({action:'delete',targetUserId:actorId,confirmation:'Admin'})).status).toBe(403);
    expect(admin.auth.admin.deleteUser).not.toHaveBeenCalled();
  });
  it('does not mutate when the pre-action audit cannot be saved',async()=>{
    logAudit.mockRejectedValue(new Error('private database detail'));
    const response=await send({action:'suspend',targetUserId:targetId});
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain('private');
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled();
  });
});

describe('admin-teacher-create',()=>{
  beforeEach(async()=>{await import('../admin-teacher-invite/index');});
  it('creates a confirmed active teacher with the admin-provided password',async()=>{
    const password='test-only-password-long-enough';
    const response=await send({email:'Teacher@Example.invalid',displayName:'Teacher',password});
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({success:true,user:{email:'teacher@example.invalid',displayName:'Teacher',role:'teacher',status:'active'}});
    expect(admin.auth.admin.createUser).toHaveBeenCalledWith({email:'teacher@example.invalid',password,email_confirm:true,
      app_metadata:{role:'teacher'},user_metadata:{display_name:'Teacher'}});
    expect(chain.update).toHaveBeenCalledWith({role:'teacher',status:'active',display_name:'Teacher'});
    expect(logAudit).toHaveBeenCalledWith(admin,actorId,'super_admin','create_teacher','user',targetId,{});
    expect(JSON.stringify(body)).not.toContain(password);
  });
  it('rejects short passwords and old invitation payloads',async()=>{
    expect((await send({email:'teacher@example.invalid',displayName:'Teacher',password:'short'})).status).toBe(400);
    expect((await send({action:'resend',targetUserId:targetId})).status).toBe(400);
    expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
  });
  it('cleans up the auth user if its active profile cannot be saved',async()=>{
    chain.single.mockResolvedValue({data:null,error:{message:'private profile error'}});
    const response=await send({email:'teacher@example.invalid',displayName:'Teacher',password:'test-only-password-long-enough'});
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain('private profile');
    expect(admin.auth.admin.deleteUser).toHaveBeenCalledWith(targetId);
  });
});
