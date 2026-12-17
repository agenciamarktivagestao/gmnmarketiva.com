-- Liga cada perfil à conta do Google que o administra (lista lida pelo Composio em 17/12/2026).
-- Só liga quando o gbp_location do cliente bate exatamente com um local da lista; o resto fica como está.
-- A conta é necessária para publicar respostas e fotos. Não mexe em conexões que já têm conta.
insert into public.gbp_conexoes (cliente_id, composio_conexao_id, conta_gbp)
select c.id, 'google_business_profile_yom-stroil', v.conta
from public.clientes c
join (values
  ('locations/7306304282974086842', 'accounts/110392337442457375744'),
  ('locations/4862942198724333916', 'accounts/110392337442457375744'),
  ('locations/11258295048265715047', 'accounts/110392337442457375744'),
  ('locations/12567270476655825189', 'accounts/110392337442457375744'),
  ('locations/5133814843473666058', 'accounts/110392337442457375744'),
  ('locations/11588371599993845343', 'accounts/110392337442457375744'),
  ('locations/4330909423595166642', 'accounts/110392337442457375744'),
  ('locations/6831528028788212683', 'accounts/110392337442457375744'),
  ('locations/15994128883303422910', 'accounts/110392337442457375744'),
  ('locations/16568858713560030590', 'accounts/110392337442457375744'),
  ('locations/10905025771538840206', 'accounts/110392337442457375744'),
  ('locations/1537135642404525646', 'accounts/110392337442457375744'),
  ('locations/17286453844671735028', 'accounts/110392337442457375744'),
  ('locations/8109590543287195892', 'accounts/110392337442457375744'),
  ('locations/11020380700238686765', 'accounts/110392337442457375744'),
  ('locations/2176127485674666560', 'accounts/110392337442457375744'),
  ('locations/11030604939048684695', 'accounts/110392337442457375744'),
  ('locations/6747473154620759023', 'accounts/110392337442457375744'),
  ('locations/7456402941893137139', 'accounts/104156633072978544744')
) as v(local, conta) on v.local = c.gbp_location
on conflict (cliente_id) do update
  set conta_gbp = excluded.conta_gbp
  where public.gbp_conexoes.conta_gbp is null;
