-- Draft course listing and proposed educator profile. Link a real Auth user only after approval.
insert into lessonlatch.educators(id,name) values('10000000-0000-4000-8000-000000000001','LessonLatch');
insert into lessonlatch.courses(id,educator_id,slug,title,summary,published) values (
 '20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','customer-churn-analysis',
 'Customer Churn Analysis','A demonstration project using synthetic subscription data. Course material is pending founder approval.', true);
insert into lessonlatch.checkpoints(id,course_id,ordinal,title,summary,is_preview) values
  ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',1,'Free preview','Review the case study and explore the synthetic dataset.',true),
  ('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001',2,'Data preparation','Inspect the schema and check for missing values and duplicates.',false),
  ('30000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001',3,'Exploratory data analysis','Explore churn rates and compare customer segments.',false),
  ('30000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000001',4,'Dashboard and recommendations','Summarize findings and propose retention experiments.',false);
insert into lessonlatch.prerequisites values
  ('20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000002','Review the Data preparation checklist before comparing segments.'),
  ('20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000004','30000000-0000-4000-8000-000000000003','Review the exploratory findings before drafting recommendations.');
insert into lessonlatch.price_versions(id,course_id,full_cents,full_shannons)
values('40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',1200,12000000);
insert into lessonlatch.checkpoint_prices values
 ('40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002',300,3000000),
 ('40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000003',400,4000000),
 ('40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000004',500,5000000);
update lessonlatch.price_versions set published=true where id='40000000-0000-4000-8000-000000000001';
insert into lessonlatch.programs(id,name,mode,genesis,payer_identity,merchant_identity,channel_id)
values('50000000-0000-4000-8000-000000000001','Pudge demonstration','simulation',
'simulation-network','simulation-payer','simulation-merchant','simulation-channel');
