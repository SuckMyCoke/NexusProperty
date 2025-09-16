
document.addEventListener("DOMContentLoaded", function() {
    const pictureMenu = document.querySelector('.picture-menu');
    
    pictureMenu.addEventListener('click', function() {
        this.classList.toggle('clicked');
    });
});

document.addEventListener('DOMContentLoaded', (event) => {
    const video = document.getElementById('welcomeVideo');
    video.autoplay = true;
    video.loop = true;
    video.play();
});