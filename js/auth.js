async function generatePKCE(){

    const array=new Uint8Array(32)
    crypto.getRandomValues(array)

    const verifier=btoa(String.fromCharCode(...array))
    .replace(/\+/g,'-')
    .replace(/\//g,'_')
    .replace(/=+$/,'')

    const encoder=new TextEncoder()
    const data=encoder.encode(verifier)

    const digest=await crypto.subtle.digest('SHA-256',data)

    const challenge=btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g,'-')
    .replace(/\//g,'_')
    .replace(/=+$/,'')

    return{verifier,challenge}

}

async function login(){

    const{verifier,challenge}=await generatePKCE()

    sessionStorage.setItem("pkce_verifier",verifier)

    const url=
        CONFIG.COGNITO_DOMAIN+
        "/login"+
        "?response_type=code"+
        "&client_id="+CONFIG.CLIENT_ID+
        "&redirect_uri="+CONFIG.REDIRECT_URI+
        "&code_challenge_method=S256"+
        "&code_challenge="+challenge

    window.location.href=url

}

async function exchangeCodeForToken(){

    const params=new URLSearchParams(window.location.search)
    const code=params.get("code")

    if(!code)return

    const verifier=sessionStorage.getItem("pkce_verifier")

    if(!verifier){
        login()
        return
    }

    const response=await fetch(
        CONFIG.COGNITO_DOMAIN+"/oauth2/token",
        {
            method:"POST",
            headers:{
            "Content-Type":"application/x-www-form-urlencoded"
            },
            body:
                "grant_type=authorization_code"+
                "&client_id="+CONFIG.CLIENT_ID+
                "&code="+code+
                "&redirect_uri="+CONFIG.REDIRECT_URI+
                "&code_verifier="+verifier
        }
    )

    const data=await response.json()

    if(!data.id_token){
        login()
        return
    }

    sessionStorage.setItem("id_token",data.id_token)

    window.history.replaceState({},document.title,"/")

}