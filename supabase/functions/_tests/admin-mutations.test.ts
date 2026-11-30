import { afterEach,beforeEach,describe,expect,it,vi } from 'vitest';

const { admin,verifyAdmin,logAudit,chain }=vi.hoisted(()=>{
  const chain={select:vi.fn(),eq:vi.fn(),in:vi.fn(),not:vi.fn(),limit:vi.fn(),single:vi.fn(),update:vi.fn(),delete:vi.fn(),then:vi.fn()};
  return {chain,verifyAdmin:vi.fn(),logAudit:vi.fn(),admin:{from:vi.fn(),rpc:vi.fn(),auth:{admin:{updateUserById:vi.fn(),deleteUser:vi.fn(),getUserById:vi.fn(),inviteUserByEmail:vi.fn()},resetPasswordForEmail:vi.fn()}}};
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
  admin.auth.admin.updateUserById.mockResolvedValue({error:null});
  admin.auth.admin.deleteUser.mockResolvedValue({error:null});
  admin.auth.admin.getUserById.mockResolvedValue({data:{user:{id:targetId,email:'teacher@example.invalid'}},error:null});
  admin.auth.admin.inviteUserByEmail.mockResolvedValue({data:{user:{id:targetId}},error:null});
  admin.auth.resetPasswordForEmail.mockResolvedValue({error:null});
  verifyAdmin.mockResolvedValue({user:{id:actorId},supabase:admin});
  logAudit.mockResolvedValue(undefined);
});
afterEach(()=>vi.unstubAllGlobals());

describe('admin-user-manage',()=>{
  beforeEach(async()=>{await import('../admin-user-manage/index');});
  it('approves a pending teacher through server metadata and records the actor',async()=>{
    const response=await send({action:'approve',targetUserId:targetId});
    expect(response.status).toBe(200);
    expect(admin.auth.admin.updateUserById).toHaveBeenCalledWith(targetId,{app_metadata:{role:'teacher'},ban_duration:'none'});
    expect(chain.update).toHaveBeenCalledWith({status:'active'});
    expect(logAudit).toHaveBeenCalledWith(admin,actorId,'super_admin','user_approve','user',targetId,{});
  });
  it.each(['suspend','unsuspend','reset_password'])('audits %s',async action=>{
    expect((await send({action,targetUserId:targetId})).status).toBe(200);
    expect(logAudit).toHaveBeenCalledWith(admin,actorId,'super_admin',`user_${action}`,'user',targetId,{});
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
    const response=await send({action:'approve',targetUserId:targetId});
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain('private');
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled();
  });
});

describe('admin-teacher-invite',()=>{
  beforeEach(async()=>{await import('../admin-teacher-invite/index');});
  it('creates a pending teacher with authoritative metadata and audits the invitation',async()=>{
    const response=await send({action:'invite',email:'teacher@example.invalid',displayName:'Teacher'});
    expect(response.status).toBe(200);
    expect(admin.auth.admin.updateUserById).toHaveBeenCalledWith(targetId,{app_metadata:{role:'teacher'}});
    expect(chain.update).toHaveBeenCalledWith({role:'teacher',status:'pending',display_name:'Teacher'});
    expect(logAudit).toHaveBeenCalledWith(admin,actorId,'super_admin','invite_teacher','user',targetId,{});
  });
  it('derives the resend address from the target user, never the caller',async()=>{
    expect((await send({action:'resend',targetUserId:targetId})).status).toBe(200);
    expect(admin.auth.resetPasswordForEmail).toHaveBeenCalledWith('teacher@example.invalid',expect.objectContaining({redirectTo:expect.stringContaining('/accept-invite')}));
    expect(logAudit).toHaveBeenCalledWith(admin,actorId,'super_admin','resend_teacher_invite','user',targetId,{});
    expect((await send({action:'resend',targetUserId:targetId,email:'attacker@example.invalid'})).status).toBe(400);
  });
  it('cleans up a new account if teacher-role provisioning fails',async()=>{
    admin.auth.admin.updateUserById.mockResolvedValue({error:{message:'private error'}});
    const response=await send({action:'invite',email:'teacher@example.invalid',displayName:'Teacher'});
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain('private');
    expect(admin.auth.admin.deleteUser).toHaveBeenCalledWith(targetId);
  });
});
