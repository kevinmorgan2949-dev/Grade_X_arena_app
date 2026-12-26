/* GRADE X Admin — emote catalogue and asset management. */
(() => {
  if (!window.supabase) return;
  const db = window.supabase.createClient(
    "https://vkojdzbhautxwcujmjiu.supabase.co",
    "sb_publishable_tbsTO1TPgn5KDoynYC8szQ_w69EiGJc",
    { auth: { storageKey: "gx-admin-auth" } }
  );
  const $ = s => document.querySelector(s);
  const make = (tag, text, parent) => { const el=document.createElement(tag); if(text!==undefined)el.textContent=text; parent.append(el); return el; };
  let editingId = null;
  let adminReady = false;

  function field(labelText, type, name, parent, value="") {
    const wrap=make("label",labelText,parent);wrap.style.cssText="display:flex;flex-direction:column;gap:6px;margin:9px 0;color:#cbb9ed;font-size:12px";
    const el=document.createElement(type==="textarea"?"textarea":type==="select"?"select":"input");
    if(type!=="textarea"&&type!=="select")el.type=type;el.name=name;if(type!=="checkbox"&&type!=="file")el.value=value;
    el.style.cssText="width:100%;padding:11px;border-radius:10px;border:1px solid #4a1d9e;background:#12052f;color:#fff;font:inherit";
    wrap.append(el);return el;
  }
  function button(text,parent,handler){const b=make("button",text,parent);b.type="button";b.style.cssText="padding:10px 13px;border-radius:10px;background:linear-gradient(90deg,#7c1fff,#c01cff);font-weight:800;margin:5px 6px 5px 0";b.onclick=handler;return b;}
  function say(box,text,error=false){box.textContent=text;box.style.color=error?"#ff9aa5":"#d6c5f4";}

  async function render(){
    if(location.hash!=="#emotes")return;
    const box=$("#other");if(!box)return;
    box.replaceChildren();box.className="card";box.style.textAlign="left";
    make("h2","Emote Catalogue",box);
    const {data:sessionData}=await db.auth.getSession();
    if(!sessionData.session){say(make("p","Admin session unavailable.",box),"Sign in to the admin dashboard first.",true);return;}
    const {data:admin,error:adminError}=await db.from("gx_emote_admins").select("user_id").eq("user_id",sessionData.session.user.id).maybeSingle();
    if(adminError||!admin){make("p","Your account is not listed in gx_emote_admins. Add its Auth user UUID using the migration's admin instruction.",box);return;}
    adminReady=true;
    const form=make("form","",box);form.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:10px;margin:14px 0";
    const name=field("Emote name","text","name",form);
    const slug=field("Slug (unique)","text","slug",form);
    const desc=field("Description","textarea","description",form);
    const category=field("Category","select","category",form);
    ["featured","free","premium","limited"].forEach(v=>make("option",v,category).value=v);
    const rarity=field("Rarity","select","rarity",form);
    ["common","rare","epic","legendary","mythic"].forEach(v=>make("option",v,rarity).value=v);
    const price=field("GC price (premium only)","number","price_gc",form,"0");
    const wins=field("Required Arena wins","number","required_wins",form,"0");
    const xp=field("Required emote XP","number","required_xp",form,"0");
    const previewType=field("Preview type","select","preview_type",form);
    ["none","image","video"].forEach(v=>make("option",v,previewType).value=v);
    const asset=field("3D/video asset (GLB, GLTF, MP4, WebM)","file","asset",form);asset.accept=".glb,.gltf,.mp4,.webm,model/gltf-binary,video/mp4,video/webm";
    const preview=field("Preview image/video","file","preview",form);preview.accept="image/png,image/jpeg,image/webp,video/mp4,video/webm";
    const limited=field("Limited-time emote","checkbox","is_limited",form);limited.style.width="auto";
    const from=field("Available from","datetime-local","available_from",form);
    const until=field("Available until","datetime-local","available_until",form);
    const published=field("Published","checkbox","is_published",form);published.style.width="auto";published.checked=false;
    const message=make("p","",box);message.style.cssText="font-size:12px;margin:8px 0";
    const save=button("SAVE EMOTE",form,async()=>{
      if(!name.value.trim()||!slug.value.trim()){say(message,"Name and slug are required.",true);return;}
      save.disabled=true;say(message,"Saving emote...");
      try{
        const session=(await db.auth.getSession()).data.session;
        let assetUrl=null,previewUrl=null;
        if(asset.files[0]){
          const file=asset.files[0],path="catalog/"+crypto.randomUUID()+"-"+file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
          const up=await db.storage.from("gx-emotes").upload(path,file,{upsert:false,contentType:file.type||"application/octet-stream"});
          if(up.error)throw up.error;assetUrl=db.storage.from("gx-emotes").getPublicUrl(path).data.publicUrl;
        }
        if(preview.files[0]){
          const file=preview.files[0],path="previews/"+crypto.randomUUID()+"-"+file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
          const up=await db.storage.from("gx-emotes").upload(path,file,{upsert:false,contentType:file.type||"application/octet-stream"});
          if(up.error)throw up.error;previewUrl=db.storage.from("gx-emotes").getPublicUrl(path).data.publicUrl;
        }
        const row={
          name:name.value.trim(),slug:slug.value.trim().toLowerCase().replace(/[^a-z0-9-]/g,"-"),
          description:desc.value.trim(),category:category.value,rarity:rarity.value,
          price_gc:Math.max(0,Number(price.value)||0),required_wins:Math.max(0,Number(wins.value)||0),
          required_xp:Math.max(0,Number(xp.value)||0),preview_type:previewType.value,
          is_limited:limited.checked,is_published:published.checked,
          available_from:from.value?new Date(from.value).toISOString():null,
          available_until:until.value?new Date(until.value).toISOString():null,
          updated_at:new Date().toISOString()
        };
        if(assetUrl)row.asset_url=assetUrl;
        if(previewUrl)row.preview_url=previewUrl;
        let result;
        if(editingId)result=await db.from("gx_emotes").update(row).eq("id",editingId);
        else result=await db.from("gx_emotes").insert({...row,created_by:session.user.id});
        if(result.error)throw result.error;
        say(message,"Emote saved.");editingId=null;form.reset();save.textContent="SAVE EMOTE";await renderList(list);
      }catch(e){say(message,e.message||"Could not save emote.",true);}
      finally{save.disabled=false;}
    });
    const cancel=button("CLEAR / NEW",form,()=>{editingId=null;form.reset();save.textContent="SAVE EMOTE";say(message,"Ready for a new emote.");});
    const list=make("div","",box);list.style.marginTop="20px";
    async function renderList(target){
      target.replaceChildren();make("h2","Existing emotes",target);
      const {data,error}=await db.from("gx_emotes").select("*").order("created_at",{ascending:false});
      if(error){make("p",error.message,target);return;}
      if(!data?.length){make("p","No emotes created yet.",target);return;}
      data.forEach(item=>{
        const row=make("div","",target);row.className="request";
        make("strong",item.name+" · "+item.category,row);
        make("small",(item.is_published?"Published":"Unpublished")+" · "+item.rarity+" · "+item.slug,row);
        button("EDIT",row,()=>{
          editingId=item.id;name.value=item.name;slug.value=item.slug;desc.value=item.description||"";
          category.value=item.category;rarity.value=item.rarity;price.value=item.price_gc||0;
          wins.value=item.required_wins||0;xp.value=item.required_xp||0;previewType.value=item.preview_type||"none";
          limited.checked=!!item.is_limited;published.checked=!!item.is_published;
          from.value=item.available_from?new Date(item.available_from).toISOString().slice(0,16):"";
          until.value=item.available_until?new Date(item.available_until).toISOString().slice(0,16):"";
          save.textContent="UPDATE EMOTE";form.scrollIntoView({behavior:"smooth",block:"start"});
        });
        button(item.is_published?"UNPUBLISH":"PUBLISH",row,async()=>{
          const {error}=await db.from("gx_emotes").update({is_published:!item.is_published,updated_at:new Date().toISOString()}).eq("id",item.id);
          if(error)alert(error.message);else await renderList(target);
        });
      });
    }
    await renderList(list);
    const grant=make("div","",box);grant.className="card";grant.style.marginTop="16px";
    make("h2","Grant a temporary emote",grant);
    const userId=field("Player Auth UUID","text","grant_user_id",grant);
    const emoteChoice=field("Emote","select","grant_emote_id",grant);
    emoteRowsForGrant();
    function emoteRowsForGrant(){
      emoteChoice.replaceChildren();
      db.from("gx_emotes").select("id,name").eq("is_published",true).then(({data})=>{
        (data||[]).forEach(item=>{const opt=make("option",item.name,emoteChoice);opt.value=item.id;});
      });
    }
    const duration=field("Duration (days, 1–30)","number","grant_days",grant,"4");duration.min="1";duration.max="30";
    button("GRANT TEMPORARY ACCESS",grant,async()=>{
      const {data,error}=await db.rpc("gx_emote_admin_grant_temporary",{p_user_id:userId.value.trim(),p_emote_id:emoteChoice.value,p_duration_days:Number(duration.value)});
      if(error)alert(error.message);else alert(data?.message||"Temporary emote access updated.");
    });
  }
  addEventListener("hashchange",()=>{if(location.hash==="#emotes")render().catch(e=>console.error(e));});
  db.auth.onAuthStateChange((event)=>{if(event!=="TOKEN_REFRESHED"&&location.hash==="#emotes")setTimeout(()=>render().catch(console.error),400);});
  if(location.hash==="#emotes")render().catch(console.error);
})();
