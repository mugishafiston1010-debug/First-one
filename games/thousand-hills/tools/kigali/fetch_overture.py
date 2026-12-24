# Downloads one Overture Maps layer around the circuit into the current folder: python3 fetch_overture.py transportation/segment
import sys,os,time,concurrent.futures as cf,pyarrow as pa,pyarrow.parquet as pq,pyarrow.fs as fs,urllib.parse as up
theme,typ=sys.argv[1].split('/');opt={}
if os.environ.get('HTTPS_PROXY'):
    px=up.urlparse(os.environ['HTTPS_PROXY']);p=dict(scheme=px.scheme,host=px.hostname,port=px.port)
    if px.username:p.update(username=up.unquote(px.username),password=up.unquote(px.password or ''))
    opt['proxy_options']=p
if os.environ.get('SSL_CERT_FILE'):opt['tls_ca_file_path']=os.environ['SSL_CERT_FILE']
f=fs.S3FileSystem(anonymous=True,region='us-west-2',**opt)
X0,X1,Y0,Y1=30.055,30.135,-1.985,-1.910
L=[i.path for i in f.get_file_info(fs.FileSelector(f'overturemaps-us-west-2/release/2026-12-16.0/theme={theme}/type={typ}')) if i.size]
t=time.time()
def one(p):
    r=pq.ParquetFile(f.open_input_file(p));m=r.metadata;ix={m.schema.column(i).path:i for i in range(m.num_columns)};out=[]
    for g in range(m.num_row_groups):
        G=m.row_group(g);st=lambda c:G.column(ix['bbox.'+c]).statistics
        if st('xmin').min>X1 or st('xmax').max<X0 or st('ymin').min>Y1 or st('ymax').max<Y0:continue
        T=r.read_row_group(g);b=T['bbox'].combine_chunks();import pyarrow.compute as pc
        k=pc.and_(pc.and_(pc.less(b.field('xmin'),X1),pc.greater(b.field('xmax'),X0)),pc.and_(pc.less(b.field('ymin'),Y1),pc.greater(b.field('ymax'),Y0)));T=T.filter(k)
        if T.num_rows:out.append(T)
    return out
R=[]
with cf.ThreadPoolExecutor(24) as ex:
    for o in ex.map(one,L):R+=o
T=pa.concat_tables(R,promote_options='default') if R else None
if T:pq.write_table(T,typ+'.parquet')
print(typ,len(L),'files',T.num_rows if T else 0,'rows',round(time.time()-t),'s')
