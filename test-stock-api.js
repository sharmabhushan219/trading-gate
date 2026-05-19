import http from 'http';

const test = async () => {
    try {
        const res = await fetch('http://localhost:3000/api/stock/RELIANCE-EQ', {
            headers: {
                // need a token if there's authentication...
            }
        });
        console.log(res.status);
    } catch (e) {
        console.error(e);
    }
}
test();
