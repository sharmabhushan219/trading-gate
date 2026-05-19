import http from 'http';

const test = async () => {
    try {
        const res = await fetch('http://localhost:3000/api/portfolio', {
            headers: {
                'authorization': 'Bearer admin-token' // Let's guess the token or we need a real token... Wait, we can just check the backend code to see how to bypass or we can write a script that queries the database directly.
            }
        });
        const data = await res.json();
        console.log(JSON.stringify(data.holdings, null, 2));
    } catch (e) {
        console.error(e);
    }
}
test();
