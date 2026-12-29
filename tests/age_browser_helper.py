"""Issue locally signed test cookies; never use production credentials."""
import base64,hashlib,hmac,json,os,time
def set_audience(page,base,audience='adult',token='mock-token'):
 secret=os.environ.get('STUDIO_SESSION_SECRET','age-test-secret')
 payload=base64.urlsafe_b64encode(json.dumps([audience,int(time.time()*1000)+25*60*1000,hashlib.sha256(token.encode()).hexdigest()],separators=(',',':')).encode()).decode().rstrip('=')
 sig=base64.urlsafe_b64encode(hmac.new(secret.encode(),('aempy-age-v1:'+payload).encode(),hashlib.sha256).digest()).decode().rstrip('=')
 page.context.add_cookies([{'name':'aempy_age_session','value':payload+'.'+sig,'url':base,'httpOnly':True}])
