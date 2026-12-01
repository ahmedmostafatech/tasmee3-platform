import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

const { client, chain } = vi.hoisted(() => {
  const chain = { select: vi.fn(),eq: vi.fn(),single: vi.fn() };
  return { chain,client: { auth: { getUser:vi.fn() },from:vi.fn(),rpc:vi.fn() } };
});
vi.mock('https://esm.sh/@supabase/supabase-js@2.49.1',()=>({createClient:()=>client}));
const id='51000000-0000-4000-8000-000000000001';
const encode=(value:unknown)=>btoa(JSON.stringify(value)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'');
const token=(aal='aal2',sub=id)=>`${encode({alg:'HS256'})}.${encode({sub,aal})}.test`;
const request=(value=token())=>new Request('https://edge.example',{headers:{Authorization:`Bearer ${value}`}});
let verifyAdmin: typeof import('./auth').verifyAdmin;

beforeEach(async()=>{
  vi.resetModules(); vi.resetAllMocks();
  vi.stubGlobal('Deno',{env:{get:(key:string)=>key==='SUPABASE_URL'?'https://db.example':'test-only-server-value'}});
  chain.select.mockReturnValue(chain);chain.eq.mockReturnValue(chain);
  chain.single.mockResolvedValue({data:{role:'super_admin',status:'active'},error:null});
  client.from.mockReturnValue(chain);
  client.auth.getUser.mockResolvedValue({data:{user:{id,app_metadata:{role:'super_admin'},user_metadata:{}}},error:null});
  client.rpc.mockResolvedValue({data:true,error:null});
  ({verifyAdmin}=await import('./auth'));
});
afterEach(()=>vi.unstubAllGlobals());

describe('verified administrative MFA boundary',()=>{
  it('verifies the exact token with Auth before accepting signed aal2 and active profile',async()=>{
    const result=await verifyAdmin(request());
    expect(client.auth.getUser).toHaveBeenCalledWith(token());
    expect(chain.eq).toHaveBeenCalledWith('id',id);
    expect(client.rpc).toHaveBeenCalledWith('consume_admin_rate',{p_actor_id:id});
    expect(result.user.id).toBe(id);
  });
  it('does not trust user_metadata role',async()=>{
    client.auth.getUser.mockResolvedValue({data:{user:{id,app_metadata:{role:'student'},user_metadata:{role:'super_admin'}}},error:null});
    await expect(verifyAdmin(request())).rejects.toMatchObject({status:403});
    expect(client.from).not.toHaveBeenCalled();
  });
  it('denies aal1 admin before privileged reads',async()=>{
    await expect(verifyAdmin(request(token('aal1')))).rejects.toMatchObject({status:403});
    expect(client.from).not.toHaveBeenCalled();
  });
  it('rejects token subject mismatch after Auth verification',async()=>{
    await expect(verifyAdmin(request(token('aal2','another-user')))).rejects.toMatchObject({status:403});
  });
  it.each(['pending','suspended'])('denies %s admin despite aal2',async status=>{
    chain.single.mockResolvedValue({data:{role:'super_admin',status},error:null});
    await expect(verifyAdmin(request())).rejects.toMatchObject({status:403});
    expect(client.rpc).not.toHaveBeenCalled();
  });
  it('fails closed on expired or invalid Auth token',async()=>{
    client.auth.getUser.mockResolvedValue({data:{user:null},error:{message:'Invalid signature'}});
    await expect(verifyAdmin(request())).rejects.toMatchObject({status:401});
    expect(client.from).not.toHaveBeenCalled();
  });
  it('does not permit mutation traffic when the rate-limit backend fails',async()=>{
    client.rpc.mockResolvedValue({data:null,error:{message:'database unavailable'}});
    await expect(verifyAdmin(request())).rejects.toMatchObject({status:503});
  });
  it('enforces the per-admin mutation limit',async()=>{
    client.rpc.mockResolvedValue({data:false,error:null});
    await expect(verifyAdmin(request())).rejects.toMatchObject({status:429});
  });
  it('separates a profile database failure from an MFA denial and hides SQL details',async()=>{
    const log=vi.spyOn(console,'error').mockImplementation(()=>{});
    chain.single.mockResolvedValue({data:null,error:{code:'42501',message:'private SQL details'}});
    let response:Response | undefined;
    try { await verifyAdmin(request()); } catch(error) { response=error as Response; }
    expect(response?.status).toBe(503);
    expect(await response!.json()).toEqual({code:'profile_unavailable',database_code:'42501',error:expect.any(String)});
    expect(log).toHaveBeenCalledWith(JSON.stringify({event:'staff_profile_lookup_failed',database_code:'42501'}));
    expect(client.rpc).not.toHaveBeenCalled();
    log.mockRestore();
  });
});
